import crypto from "crypto";
import { Queue } from "bullmq";
import { getRedisConfig } from "../../config/redis.config";
import { logger } from "../../common/utils/logger";
import { MailPriority, NormalizedMailPayload } from "./mail.types";

export const MAIL_QUEUE_NAME = "mail-queue";

export enum MailJobType {
  SEND_MAIL = "send-mail",
}

const PRIORITY_MAP: Record<MailPriority, number> = {
  high: 1,
  normal: 5,
  low: 10,
};

/**
 * Converts any arbitrary idempotencyKey into a BullMQ-safe jobId
 * (BullMQ forbids ":" in custom jobId strings).
 */
export function toMailJobId(idempotencyKey: string): string {
  const hash = crypto
    .createHash("sha256")
    .update(idempotencyKey)
    .digest("hex")
    .slice(0, 32);
  return `mail_${hash}`;
}

export const mailQueue = new Queue<NormalizedMailPayload>(MAIL_QUEUE_NAME, {
  connection: getRedisConfig(),
  defaultJobOptions: {
    attempts: Number(process.env.MAIL_MAX_ATTEMPTS || 5),
    backoff: {
      type: "exponential",
      delay: Number(process.env.MAIL_BACKOFF_DELAY_MS || 2000),
    },
    removeOnComplete: {
      count: 1000,
    },
    removeOnFail: {
      count: 2000,
    },
  },
});

mailQueue.on("error", (err: Error) => {
  logger.error("mail_queue_error", { error: err.message });
});

export async function enqueueMailJob(
  payload: NormalizedMailPayload,
  opts?: { delayMs?: number }
): Promise<string | undefined> {
  const jobId = payload.idempotencyKey
    ? toMailJobId(payload.idempotencyKey)
    : undefined;

  const job = await mailQueue.add(MailJobType.SEND_MAIL, payload, {
    ...(jobId ? { jobId } : {}),
    ...(opts?.delayMs && opts.delayMs > 0 ? { delay: opts.delayMs } : {}),
    priority: PRIORITY_MAP[payload.priority] ?? PRIORITY_MAP.normal,
  });

  return job.id;
}

export async function enqueueBulkMailJobs(
  payloads: NormalizedMailPayload[],
  opts?: { delayMs?: number }
): Promise<Array<string | undefined>> {
  if (payloads.length === 0) return [];

  const jobs = payloads.map((payload) => {
    const jobId = payload.idempotencyKey
      ? toMailJobId(payload.idempotencyKey)
      : undefined;

    return {
      name: MailJobType.SEND_MAIL,
      data: payload,
      opts: {
        ...(jobId ? { jobId } : {}),
        ...(opts?.delayMs && opts.delayMs > 0 ? { delay: opts.delayMs } : {}),
        priority: PRIORITY_MAP[payload.priority] ?? PRIORITY_MAP.normal,
      },
    };
  });

  const added = await mailQueue.addBulk(jobs);
  return added.map((j) => j.id);
}

export async function closeMailQueue(): Promise<void> {
  try {
    await Promise.race([
      mailQueue.close(),
      new Promise<void>((resolve) => setTimeout(resolve, 300)),
    ]);
  } catch (error) {
    logger.error("mail_queue_close_error", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
