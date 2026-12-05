import { Worker, Job } from "bullmq";
import { getRedisConfig } from "../../config/redis.config";
import { logger } from "../../common/utils/logger";
import { MAIL_QUEUE_NAME, MailJobType } from "./mail.queue";
import { NormalizedMailPayload } from "./mail.types";
import { mailService } from "./mail.service";

let mailWorker: Worker<NormalizedMailPayload> | null = null;

export const initMailWorker = (): Worker<NormalizedMailPayload> => {
  if (mailWorker) {
    return mailWorker;
  }

  mailWorker = new Worker<NormalizedMailPayload>(
    MAIL_QUEUE_NAME,
    async (job: Job<NormalizedMailPayload>) => {
      if (job.name !== MailJobType.SEND_MAIL) {
        throw new Error(`Unknown mail job type: ${job.name}`);
      }
      return await mailService.processMailJob(job.data);
    },
    {
      connection: getRedisConfig(),
      concurrency: Number(process.env.MAIL_WORKER_CONCURRENCY || 5),
      limiter: {
        max: Number(process.env.MAIL_RATE_LIMIT_MAX || 20),
        duration: Number(process.env.MAIL_RATE_LIMIT_DURATION_MS || 1000),
      },
    }
  );

  mailWorker.on("completed", (job: Job<NormalizedMailPayload>) => {
    logger.info("mail_worker_job_completed", {
      jobId: job.id,
      category: job.data?.metadata?.category,
      idempotencyKey: job.data?.idempotencyKey,
    });
  });

  mailWorker.on("failed", (job: Job<NormalizedMailPayload> | undefined, err: Error) => {
    const maxAttempts = job?.opts?.attempts ?? 1;
    const isFinalAttempt = (job?.attemptsMade ?? 0) >= maxAttempts;

    logger.error("mail_worker_job_failed", {
      jobId: job?.id,
      attemptsMade: job?.attemptsMade,
      maxAttempts,
      isFinalAttempt,
      category: job?.data?.metadata?.category,
      idempotencyKey: job?.data?.idempotencyKey,
      outboxId: job?.data?.outboxId,
      error: err.message,
    });

    if (job && isFinalAttempt) {
      void mailService.handleExhaustedJob(job.data, err);
    }
  });

  mailWorker.on("error", (err: Error) => {
    logger.error("mail_worker_error", { error: err.message });
  });

  logger.info("mail_worker_initialized");
  return mailWorker;
};

export const closeMailWorker = async (): Promise<void> => {
  if (mailWorker) {
    try {
      await Promise.race([
        mailWorker.close(),
        new Promise<void>((resolve) => setTimeout(resolve, 300)),
      ]);
      mailWorker = null;
      logger.info("mail_worker_closed");
    } catch (error) {
      logger.error("mail_worker_close_error", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
};
