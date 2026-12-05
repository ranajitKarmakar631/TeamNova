import "dotenv/config";
import connectDatabase, { disconnectDatabase } from "./config/database.config";
import { logger } from "./common/utils/logger";
import { redis } from "./redis/redis.service";
import {
  closeSocketEmitter,
  getSocketEmitter,
} from "./modules/chats/socket/socket.instance";
import {
  closeNotificationQueue,
  closeNotificationWorker,
  initNotificationWorker,
} from "./modules/notification";
import {
  closeMeetingReminderQueue,
  closeMeetingWorker,
  initMeetingWorker,
} from "./modules/meeting";
import {
  startOutboxDispatcher,
  stopOutboxDispatcher,
} from "./modules/outbox";

/**
 * Standalone BullMQ worker process entrypoint so background jobs can scale
 * independently of the HTTP + Socket.IO API instances.
 */
async function startWorkers(): Promise<void> {
  await connectDatabase();
  const pong = await redis.ping();
  if (pong !== "PONG") {
    throw new Error("Redis health check failed in worker process");
  }

  getSocketEmitter();
  initNotificationWorker();
  initMeetingWorker();
  startOutboxDispatcher();
  logger.info("workers_started");
}

async function shutdownWorkers(signal: string): Promise<void> {
  logger.info("workers_shutting_down", { signal });
  stopOutboxDispatcher();
  closeSocketEmitter();
  try {
    await Promise.allSettled([closeMeetingWorker(), closeNotificationWorker()]);
    await Promise.allSettled([
      closeMeetingReminderQueue(),
      closeNotificationQueue(),
    ]);
    await redis.quit().catch(() => undefined);
    await disconnectDatabase();
    process.exit(0);
  } catch (error) {
    logger.error("workers_shutdown_error", { error });
    process.exit(1);
  }
}

process.on("SIGINT", () => void shutdownWorkers("SIGINT"));
process.on("SIGTERM", () => void shutdownWorkers("SIGTERM"));

void startWorkers();

