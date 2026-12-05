import crypto from "crypto";
import { UnrecoverableError } from "bullmq";
import { BadRequestException } from "../../common/utils/appError";
import { logger } from "../../common/utils/logger";
import { redis } from "../../redis/redis.service";
import { REDIS_KEYS } from "../../redis/redis.keys";
import { enqueueBulkMailJobs, enqueueMailJob } from "./mail.queue";
import {
  isDbConnected,
  markOutboxFailure,
  markOutboxQueued,
  markOutboxSent,
  persistMailOutboxRecord,
} from "./mail.outbox";
import MailOutboxModel, { MailOutboxStatus } from "./mail.model";
import { renderMailTemplate } from "./mail.templates";
import {
  dispatchViaSmtp,
  isPermanentMailError,
  isValidEmailAddress,
  sanitizeHeaderValue,
} from "./mail.transport";
import {
  MailMessageInput,
  NormalizedMailPayload,
  QueueMailOptions,
  SendMailResult,
} from "./mail.types";

const DEFAULT_IDEMPOTENCY_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const PROCESSING_LOCK_TTL_SECONDS = 120; // 2 minutes
const MAX_RECIPIENTS_PER_EMAIL = 100;

function hashIdempotencyKey(key: string): string {
  return crypto.createHash("sha256").update(key).digest("hex");
}

function normalizeEmailList(
  value: string | string[] | undefined,
  fieldName: string
): string[] {
  if (!value) return [];
  const rawList = Array.isArray(value) ? value : [value];
  const normalized: string[] = [];
  const seen = new Set<string>();

  for (const item of rawList) {
    if (typeof item !== "string") continue;
    const cleaned = sanitizeHeaderValue(item).toLowerCase();
    if (!cleaned) continue;
    if (!isValidEmailAddress(cleaned)) {
      throw new BadRequestException(
        `Invalid email address in '${fieldName}': ${cleaned}`
      );
    }
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      normalized.push(cleaned);
    }
  }

  return normalized;
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeMailInput(
  input: MailMessageInput
): NormalizedMailPayload {
  const to = normalizeEmailList(input.to, "to");
  if (to.length === 0) {
    throw new BadRequestException("At least one valid 'to' email address is required");
  }

  const cc = normalizeEmailList(input.cc, "cc");
  const bcc = normalizeEmailList(input.bcc, "bcc");

  if (to.length + cc.length + bcc.length > MAX_RECIPIENTS_PER_EMAIL) {
    throw new BadRequestException(
      `Total recipients cannot exceed ${MAX_RECIPIENTS_PER_EMAIL} per email`
    );
  }

  let replyTo: string | undefined;
  if (input.replyTo) {
    const cleanedReplyTo = sanitizeHeaderValue(input.replyTo).toLowerCase();
    if (!isValidEmailAddress(cleanedReplyTo)) {
      throw new BadRequestException(`Invalid 'replyTo' email address: ${cleanedReplyTo}`);
    }
    replyTo = cleanedReplyTo;
  }

  let subject = input.subject ? sanitizeHeaderValue(input.subject) : "";
  let text = input.text?.trim() || "";
  let html = input.html;

  if (input.template) {
    const rendered = renderMailTemplate(input.template);
    if (!subject) subject = sanitizeHeaderValue(rendered.subject);
    if (!text) text = rendered.text;
    if (!html) html = rendered.html;
  }

  if (!subject) {
    throw new BadRequestException("Email subject is required");
  }

  if (!text && html) {
    text = stripHtmlTags(html) || subject;
  }
  if (!text && !html) {
    throw new BadRequestException("Email text or html content is required");
  }

  return {
    to,
    ...(cc.length > 0 ? { cc } : {}),
    ...(bcc.length > 0 ? { bcc } : {}),
    ...(replyTo ? { replyTo } : {}),
    ...(input.from ? { from: sanitizeHeaderValue(input.from) } : {}),
    subject,
    text,
    ...(html ? { html } : {}),
    ...(input.attachments?.length ? { attachments: input.attachments } : {}),
    ...(input.headers ? { headers: input.headers } : {}),
    priority: input.priority || "normal",
    ...(input.idempotencyKey?.trim()
      ? { idempotencyKey: input.idempotencyKey.trim() }
      : {}),
    idempotencyTtlSeconds:
      input.idempotencyTtlSeconds && input.idempotencyTtlSeconds > 0
        ? Math.floor(input.idempotencyTtlSeconds)
        : DEFAULT_IDEMPOTENCY_TTL_SECONDS,
    ...(input.metadata ? { metadata: input.metadata } : {}),
  };
}

class MailService {
  private async isAlreadySent(idempotencyKey: string): Promise<boolean> {
    try {
      const keyHash = hashIdempotencyKey(idempotencyKey);
      const exists = await redis.get(REDIS_KEYS.MAIL_SENT(keyHash));
      return Boolean(exists);
    } catch (err) {
      logger.warn("mail_idempotency_read_failed", {
        idempotencyKey,
        error: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  }

  private async acquireProcessingLock(idempotencyKey: string): Promise<boolean> {
    try {
      const keyHash = hashIdempotencyKey(idempotencyKey);
      const result = await redis.set(
        REDIS_KEYS.MAIL_LOCK(keyHash),
        "1",
        "EX",
        PROCESSING_LOCK_TTL_SECONDS,
        "NX"
      );
      return result === "OK";
    } catch (err) {
      // Fail-open if Redis is temporarily unreachable so emails still deliver
      logger.warn("mail_lock_acquire_failed", {
        idempotencyKey,
        error: err instanceof Error ? err.message : String(err),
      });
      return true;
    }
  }

  private async releaseProcessingLock(idempotencyKey: string): Promise<void> {
    try {
      const keyHash = hashIdempotencyKey(idempotencyKey);
      await redis.del(REDIS_KEYS.MAIL_LOCK(keyHash));
    } catch {
      // Ignore lock cleanup errors; TTL will expire it
    }
  }

  private async markAsSent(
    idempotencyKey: string,
    ttlSeconds: number,
    messageId: string
  ): Promise<void> {
    try {
      const keyHash = hashIdempotencyKey(idempotencyKey);
      await redis.set(
        REDIS_KEYS.MAIL_SENT(keyHash),
        JSON.stringify({ messageId, sentAt: new Date().toISOString() }),
        "EX",
        ttlSeconds
      );
      await redis.del(REDIS_KEYS.MAIL_LOCK(keyHash));
    } catch (err) {
      logger.warn("mail_idempotency_mark_failed", {
        idempotencyKey,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  /**
   * Enqueues an email for asynchronous, retryable delivery via BullMQ.
   * Falls back to direct SMTP dispatch if the queue is unavailable and
   * `fallbackToDirect` is not explicitly set to `false`.
   */
  async queueMail(
    input: MailMessageInput,
    opts?: QueueMailOptions
  ): Promise<SendMailResult> {
    const payload = normalizeMailInput(input);

    if (
      payload.idempotencyKey &&
      (await this.isAlreadySent(payload.idempotencyKey))
    ) {
      logger.info("mail_deduplicated_before_queue", {
        idempotencyKey: payload.idempotencyKey,
        category: payload.metadata?.category,
      });
      return {
        status: "DEDUPLICATED",
        queued: false,
        deduplicated: true,
      };
    }

    const { outbox, deduplicated } = await persistMailOutboxRecord(payload);
    if (deduplicated) {
      return {
        status: "DEDUPLICATED",
        queued: false,
        deduplicated: true,
        outboxId: outbox?._id.toString(),
      };
    }

    const enrichedPayload: NormalizedMailPayload = outbox
      ? { ...payload, outboxId: outbox._id.toString() }
      : payload;

    try {
      const jobId = await enqueueMailJob(enrichedPayload, { delayMs: opts?.delayMs });
      await markOutboxQueued(enrichedPayload.outboxId, jobId);
      return {
        status: "QUEUED",
        queued: true,
        jobId,
        outboxId: enrichedPayload.outboxId,
      };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      logger.warn("mail_queue_enqueue_failed", {
        idempotencyKey: payload.idempotencyKey,
        outboxId: enrichedPayload.outboxId,
        error: errorMsg,
      });

      if (opts?.fallbackToDirect === false) {
        const nextStatus = await markOutboxFailure(enrichedPayload.outboxId, err);
        return {
          status:
            nextStatus === MailOutboxStatus.DEAD_LETTER
              ? "DEAD_LETTER"
              : "RETRYING",
          queued: false,
          outboxId: enrichedPayload.outboxId,
          error: errorMsg,
        };
      }

      try {
        return await this.dispatchNormalized(enrichedPayload);
      } catch (directErr) {
        const nextStatus = await markOutboxFailure(
          enrichedPayload.outboxId,
          directErr
        );
        return {
          status:
            nextStatus === MailOutboxStatus.DEAD_LETTER
              ? "DEAD_LETTER"
              : "RETRYING",
          queued: false,
          outboxId: enrichedPayload.outboxId,
          error:
            directErr instanceof Error ? directErr.message : String(directErr),
        };
      }
    }
  }

  /**
   * High-throughput batch enqueueing for bulk emails (e.g., workspace bulk invites).
   * Deduplicates against already-sent idempotency keys and uses BullMQ `addBulk`.
   */
  async queueBulkMail(
    inputs: MailMessageInput[],
    opts?: QueueMailOptions
  ): Promise<SendMailResult[]> {
    if (inputs.length === 0) return [];

    const normalized = inputs.map((input) => normalizeMailInput(input));
    const toEnqueue: NormalizedMailPayload[] = [];
    const toEnqueueOriginalIndices: number[] = [];
    const results: SendMailResult[] = new Array(normalized.length);

    for (let i = 0; i < normalized.length; i++) {
      const item = normalized[i];
      if (item.idempotencyKey && (await this.isAlreadySent(item.idempotencyKey))) {
        results[i] = {
          status: "DEDUPLICATED",
          queued: false,
          deduplicated: true,
        };
        continue;
      }

      const { outbox, deduplicated } = await persistMailOutboxRecord(item);
      if (deduplicated) {
        results[i] = {
          status: "DEDUPLICATED",
          queued: false,
          deduplicated: true,
          outboxId: outbox?._id.toString(),
        };
      } else {
        toEnqueue.push(outbox ? { ...item, outboxId: outbox._id.toString() } : item);
        toEnqueueOriginalIndices.push(i);
      }
    }

    if (toEnqueue.length === 0) {
      return results;
    }

    try {
      const jobIds = await enqueueBulkMailJobs(toEnqueue, {
        delayMs: opts?.delayMs,
      });
      await Promise.all(
        toEnqueue.map((item, idx) =>
          markOutboxQueued(item.outboxId, jobIds[idx])
        )
      );
      toEnqueueOriginalIndices.forEach((origIdx, idx) => {
        results[origIdx] = {
          status: "QUEUED",
          queued: true,
          jobId: jobIds[idx],
          outboxId: toEnqueue[idx].outboxId,
        };
      });
      return results;
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      logger.warn("mail_bulk_queue_enqueue_failed", {
        count: toEnqueue.length,
        error: errorMsg,
      });

      if (opts?.fallbackToDirect === false) {
        await Promise.all(
          toEnqueue.map((item) => markOutboxFailure(item.outboxId, err))
        );
        toEnqueueOriginalIndices.forEach((origIdx, idx) => {
          results[origIdx] = {
            status: "RETRYING",
            queued: false,
            outboxId: toEnqueue[idx].outboxId,
            error: errorMsg,
          };
        });
        return results;
      }

      const directResults = await Promise.all(
        toEnqueue.map(async (item) => {
          try {
            return await this.dispatchNormalized(item);
          } catch (directErr) {
            const nextStatus = await markOutboxFailure(item.outboxId, directErr);
            return {
              status:
                nextStatus === MailOutboxStatus.DEAD_LETTER
                  ? ("DEAD_LETTER" as const)
                  : ("RETRYING" as const),
              queued: false,
              outboxId: item.outboxId,
              error:
                directErr instanceof Error
                  ? directErr.message
                  : String(directErr),
            };
          }
        })
      );
      toEnqueueOriginalIndices.forEach((origIdx, idx) => {
        results[origIdx] = directResults[idx];
      });
      return results;
    }
  }

  /**
   * Dispatches an email immediately (still respecting idempotency locks/keys).
   */
  async sendMailNow(input: MailMessageInput): Promise<SendMailResult> {
    const payload = normalizeMailInput(input);
    return await this.dispatchNormalized(payload);
  }

  /**
   * Worker entry point called by BullMQ. Throws `UnrecoverableError` on
   * permanent SMTP errors (5xx / invalid credentials) so BullMQ does not
   * waste retries on permanently bounced messages.
   */
  async processMailJob(payload: NormalizedMailPayload): Promise<SendMailResult> {
    return await this.executeWithIdempotency(payload, {
      wrapPermanentAsUnrecoverable: true,
    });
  }

  private async dispatchNormalized(
    payload: NormalizedMailPayload
  ): Promise<SendMailResult> {
    return await this.executeWithIdempotency(payload, {
      wrapPermanentAsUnrecoverable: false,
    });
  }

  /**
   * Called when a BullMQ job exhausts all retries or hits UnrecoverableError.
   * Transitions the MongoDB MailOutbox record to `RETRYING` (for outer recovery)
   * or `DEAD_LETTER` (for permanent errors / max recovery attempts exceeded).
   */
  async handleExhaustedJob(
    payload: NormalizedMailPayload | undefined,
    err: Error
  ): Promise<void> {
    if (!payload?.outboxId) return;
    const nextStatus = await markOutboxFailure(payload.outboxId, err);
    logger.warn("mail_outbox_job_exhausted", {
      outboxId: payload.outboxId,
      idempotencyKey: payload.idempotencyKey,
      nextStatus,
      error: err.message,
    });
  }

  /**
   * Lists failed/dead-lettered or retrying mail records from MongoDB for inspection.
   */
  async listFailedMails(limit = 50) {
    if (!isDbConnected()) return [];
    return await MailOutboxModel.find({
      status: { $in: [MailOutboxStatus.DEAD_LETTER, MailOutboxStatus.RETRYING] },
    })
      .sort({ updatedAt: -1 })
      .limit(Math.min(Math.max(limit, 1), 200))
      .lean();
  }

  /**
   * Manually replays a `DEAD_LETTER` or `RETRYING` mail record by its outbox ID.
   */
  async replayDeadLetterMail(outboxId: string): Promise<SendMailResult> {
    if (!isDbConnected()) {
      throw new Error("Database is not connected");
    }
    const doc = await MailOutboxModel.findById(outboxId);
    if (!doc) {
      throw new Error("Mail outbox record not found");
    }
    if (doc.status === MailOutboxStatus.SENT) {
      return {
        status: "DEDUPLICATED",
        queued: false,
        deduplicated: true,
        outboxId: doc._id.toString(),
      };
    }

    doc.status = MailOutboxStatus.PENDING;
    doc.nextRetryAt = new Date();
    doc.attempts = 0;
    await doc.save();

    const payload: NormalizedMailPayload = {
      ...doc.payload,
      outboxId: doc._id.toString(),
    };
    const jobId = await enqueueMailJob(payload);
    await markOutboxQueued(doc._id.toString(), jobId);

    return {
      status: "QUEUED",
      queued: true,
      jobId,
      outboxId: doc._id.toString(),
    };
  }

  private async executeWithIdempotency(
    payload: NormalizedMailPayload,
    opts: { wrapPermanentAsUnrecoverable: boolean }
  ): Promise<SendMailResult> {
    if (
      payload.idempotencyKey &&
      (await this.isAlreadySent(payload.idempotencyKey))
    ) {
      logger.info("mail_deduplicated", {
        idempotencyKey: payload.idempotencyKey,
        category: payload.metadata?.category,
      });
      return {
        status: "DEDUPLICATED",
        queued: false,
        deduplicated: true,
      };
    }

    if (payload.idempotencyKey) {
      const acquired = await this.acquireProcessingLock(payload.idempotencyKey);
      if (!acquired) {
        logger.info("mail_lock_contention_deduplicated", {
          idempotencyKey: payload.idempotencyKey,
        });
        return {
          status: "DEDUPLICATED",
          queued: false,
          deduplicated: true,
        };
      }
    }

    try {
      const { messageId, previewUrl } = await dispatchViaSmtp(payload);
      if (payload.idempotencyKey) {
        await this.markAsSent(
          payload.idempotencyKey,
          payload.idempotencyTtlSeconds,
          messageId
        );
      }
      await markOutboxSent(payload.outboxId, messageId);
      return {
        status: "SENT",
        queued: false,
        outboxId: payload.outboxId,
        messageId,
        previewUrl,
      };
    } catch (err) {
      if (payload.idempotencyKey) {
        await this.releaseProcessingLock(payload.idempotencyKey);
      }
      const errorMsg = err instanceof Error ? err.message : String(err);
      if (opts.wrapPermanentAsUnrecoverable && isPermanentMailError(err)) {
        throw new UnrecoverableError(`Permanent mail error: ${errorMsg}`);
      }
      if (!opts.wrapPermanentAsUnrecoverable) {
        logger.error("mail_direct_dispatch_failed", {
          idempotencyKey: payload.idempotencyKey,
          category: payload.metadata?.category,
          error: errorMsg,
        });
      }
      throw err;
    }
  }
}

export const mailService = new MailService();
