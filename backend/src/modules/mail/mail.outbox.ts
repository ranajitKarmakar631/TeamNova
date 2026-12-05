import mongoose from "mongoose";
import { logger } from "../../common/utils/logger";
import MailOutboxModel, {
  MailOutboxDocument,
  MailOutboxStatus,
} from "./mail.model";
import { enqueueMailJob } from "./mail.queue";
import { isPermanentMailError } from "./mail.transport";
import { NormalizedMailPayload } from "./mail.types";

const SWEEP_INTERVAL_MS = Number(
  process.env.MAIL_OUTBOX_SWEEP_INTERVAL_MS || 30_000
);
const STALE_PENDING_MS = 30_000;
const STALE_QUEUED_MS = 10 * 60_000;
const RECOVERY_BATCH_SIZE = 25;

let sweeperTimer: NodeJS.Timeout | null = null;
let isSweeping = false;

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function computeNextMailRetryAt(attemptNumber: number): Date {
  // 1m, 5m, 15m, 30m, 60m
  const delaysMinutes = [1, 5, 15, 30, 60];
  const idx = Math.min(Math.max(attemptNumber - 1, 0), delaysMinutes.length - 1);
  return new Date(Date.now() + delaysMinutes[idx] * 60_000);
}

/**
 * Creates (or retrieves existing) outbox record for a normalized mail payload.
 * Returns `{ outbox, deduplicated }` when DB is connected, or `{ outbox: null, deduplicated: false }`
 * if DB is unavailable (e.g. unit test without MongoDB).
 */
export async function persistMailOutboxRecord(
  payload: NormalizedMailPayload
): Promise<{ outbox: MailOutboxDocument | null; deduplicated: boolean }> {
  if (!isDbConnected()) {
    return { outbox: null, deduplicated: false };
  }

  if (payload.idempotencyKey) {
    const existing = await MailOutboxModel.findOne({
      idempotencyKey: payload.idempotencyKey,
    });
    if (existing) {
      if (
        existing.status === MailOutboxStatus.SENT ||
        existing.status === MailOutboxStatus.QUEUED ||
        existing.status === MailOutboxStatus.PENDING
      ) {
        return { outbox: existing, deduplicated: true };
      }
      // If RETRYING or DEAD_LETTER and caller explicitly re-submitted, allow re-use
      return { outbox: existing, deduplicated: false };
    }
  }

  try {
    const created = await MailOutboxModel.create({
      idempotencyKey: payload.idempotencyKey ?? null,
      status: MailOutboxStatus.PENDING,
      payload,
      attempts: 0,
      nextRetryAt: new Date(),
    });
    return { outbox: created, deduplicated: false };
  } catch (err: any) {
    // Handle concurrent unique-key race on idempotencyKey
    if (err?.code === 11000 && payload.idempotencyKey) {
      const existing = await MailOutboxModel.findOne({
        idempotencyKey: payload.idempotencyKey,
      });
      return { outbox: existing, deduplicated: true };
    }
    logger.warn("mail_outbox_persist_failed", {
      idempotencyKey: payload.idempotencyKey,
      error: err instanceof Error ? err.message : String(err),
    });
    return { outbox: null, deduplicated: false };
  }
}

export async function markOutboxQueued(
  outboxId: string | undefined,
  jobId: string | undefined
): Promise<void> {
  if (!outboxId || !isDbConnected()) return;
  await MailOutboxModel.findByIdAndUpdate(outboxId, {
    $set: {
      status: MailOutboxStatus.QUEUED,
      ...(jobId ? { jobId } : {}),
      lockedAt: new Date(),
    },
  }).catch(() => undefined);
}

export async function markOutboxSent(
  outboxId: string | undefined,
  messageId: string
): Promise<void> {
  if (!outboxId || !isDbConnected()) return;
  await MailOutboxModel.findByIdAndUpdate(outboxId, {
    $set: {
      status: MailOutboxStatus.SENT,
      messageId,
      sentAt: new Date(),
      lockedAt: null,
      lastError: null,
    },
  }).catch(() => undefined);
}

export async function markOutboxFailure(
  outboxId: string | undefined,
  err: unknown
): Promise<MailOutboxStatus> {
  const permanent = isPermanentMailError(err);
  const errorMsg = err instanceof Error ? err.message : String(err);

  if (!outboxId || !isDbConnected()) {
    return permanent ? MailOutboxStatus.DEAD_LETTER : MailOutboxStatus.RETRYING;
  }

  const doc = await MailOutboxModel.findById(outboxId);
  if (!doc || doc.status === MailOutboxStatus.SENT) {
    return doc?.status ?? MailOutboxStatus.SENT;
  }

  const nextAttempts = doc.attempts + 1;
  const shouldDeadLetter =
    permanent || nextAttempts >= doc.maxRecoveryAttempts;

  const nextStatus = shouldDeadLetter
    ? MailOutboxStatus.DEAD_LETTER
    : MailOutboxStatus.RETRYING;

  doc.attempts = nextAttempts;
  doc.status = nextStatus;
  doc.isPermanentFailure = permanent;
  doc.lastError = errorMsg.slice(0, 1000);
  doc.lockedAt = null;
  if (!shouldDeadLetter) {
    doc.nextRetryAt = computeNextMailRetryAt(nextAttempts);
  }
  await doc.save().catch(() => undefined);

  return nextStatus;
}

/**
 * Sweeps MongoDB MailOutbox for:
 * 1. `RETRYING` records whose `nextRetryAt` has elapsed
 * 2. Stale `PENDING` records (>30s old, e.g. crash before enqueue)
 * 3. Stale `QUEUED` records (>10m old, e.g. Redis lost job)
 */
export async function sweepMailOutbox(): Promise<{
  requeued: number;
  failed: number;
}> {
  if (!isDbConnected() || isSweeping) {
    return { requeued: 0, failed: 0 };
  }

  isSweeping = true;
  let requeued = 0;
  let failed = 0;

  try {
    const now = new Date();
    const stalePendingBefore = new Date(now.getTime() - STALE_PENDING_MS);
    const staleQueuedBefore = new Date(now.getTime() - STALE_QUEUED_MS);

    const candidates = await MailOutboxModel.find({
      $or: [
        {
          status: MailOutboxStatus.RETRYING,
          nextRetryAt: { $lte: now },
        },
        {
          status: MailOutboxStatus.PENDING,
          updatedAt: { $lte: stalePendingBefore },
        },
        {
          status: MailOutboxStatus.QUEUED,
          updatedAt: { $lte: staleQueuedBefore },
        },
      ],
    })
      .sort({ nextRetryAt: 1 })
      .limit(RECOVERY_BATCH_SIZE);

    for (const doc of candidates) {
      // Atomically claim record to prevent duplicate re-enqueue across worker replicas
      const claimed = await MailOutboxModel.findOneAndUpdate(
        {
          _id: doc._id,
          status: doc.status,
          updatedAt: doc.updatedAt,
        },
        {
          $set: {
            status: MailOutboxStatus.QUEUED,
            lockedAt: new Date(),
          },
        },
        { new: true }
      );

      if (!claimed) continue;

      try {
        const payload: NormalizedMailPayload = {
          ...claimed.payload,
          outboxId: claimed._id.toString(),
        };
        const jobId = await enqueueMailJob(payload);
        if (jobId) {
          claimed.jobId = jobId;
          await claimed.save().catch(() => undefined);
        }
        requeued++;
      } catch (err) {
        failed++;
        await markOutboxFailure(claimed._id.toString(), err);
      }
    }

    if (requeued > 0 || failed > 0) {
      logger.info("mail_outbox_sweep_completed", { requeued, failed });
    }
  } catch (err) {
    logger.error("mail_outbox_sweep_error", {
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    isSweeping = false;
  }

  return { requeued, failed };
}

export function startMailOutboxSweeper(): void {
  if (sweeperTimer) return;
  sweeperTimer = setInterval(() => {
    void sweepMailOutbox();
  }, SWEEP_INTERVAL_MS);
  sweeperTimer.unref();
  logger.info("mail_outbox_sweeper_started", {
    intervalMs: SWEEP_INTERVAL_MS,
  });
}

export function stopMailOutboxSweeper(): void {
  if (sweeperTimer) {
    clearInterval(sweeperTimer);
    sweeperTimer = null;
    logger.info("mail_outbox_sweeper_stopped");
  }
}
