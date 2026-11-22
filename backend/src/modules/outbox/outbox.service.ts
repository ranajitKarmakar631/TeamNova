import mongoose, { ClientSession } from "mongoose";
import OutboxEventModel, {
  OutboxEventDocument,
  OutboxEventType,
  OutboxStatus,
} from "./outbox.model";
import { v4 as uuidv4 } from "uuid";
import { notificationQueue, NotificationJobData } from "../notification/notification.queue";
import { getIO } from "../chats/socket/socket.instance";
import { logger } from "../../common/utils/logger";

export interface CreateOutboxEventParams {
  eventType: OutboxEventType;
  aggregateId: string;
  aggregateType?: string;
  workspaceId: string;
  payload: Record<string, any>;
}

/**
 * Inserts an outbox event within an existing MongoDB transaction session.
 */
export async function insertOutboxEvent(
  params: CreateOutboxEventParams,
  session?: ClientSession
): Promise<OutboxEventDocument> {
  const eventId = `evt_${uuidv4()}`;

  const docs = await OutboxEventModel.create(
    [
      {
        eventId,
        eventType: params.eventType,
        aggregateId: params.aggregateId,
        aggregateType: params.aggregateType || "Comment",
        workspaceId: params.workspaceId,
        payload: params.payload,
        status: OutboxStatus.PENDING,
        retryCount: 0,
        scheduledFor: new Date(),
      },
    ],
    session ? { session } : {}
  );

  return docs[0];
}

/**
 * Dispatches pending outbox events to BullMQ and Socket.IO.
 * Guarantees idempotent queuing with deterministic job IDs.
 */
export async function dispatchOutboxEvents(batchSize = 25): Promise<number> {
  const now = new Date();

  // Find candidate events
  const pendingEvents = await OutboxEventModel.find({
    status: OutboxStatus.PENDING,
    scheduledFor: { $lte: now },
  })
    .sort({ scheduledFor: 1, _id: 1 })
    .limit(batchSize)
    .lean();

  if (!pendingEvents.length) {
    return 0;
  }

  let dispatchedCount = 0;

  for (const event of pendingEvents) {
    // Atomically claim the event to prevent concurrent dispatcher racing
    const claimed = await OutboxEventModel.findOneAndUpdate(
      {
        _id: event._id,
        status: OutboxStatus.PENDING,
      },
      {
        $set: { status: OutboxStatus.PROCESSING },
      },
      { new: true }
    );

    if (!claimed) {
      continue;
    }

    try {
      if (claimed.eventType === OutboxEventType.COMMENT_CREATED) {
        await processCommentCreatedEvent(claimed);
      } else if (claimed.eventType === OutboxEventType.COMMENT_UPDATED) {
        await processCommentUpdatedEvent(claimed);
      } else if (claimed.eventType === OutboxEventType.COMMENT_DELETED) {
        await processCommentDeletedEvent(claimed);
      } else if (claimed.eventType === OutboxEventType.COMMENT_REACTION) {
        await processCommentReactionEvent(claimed);
      }

      // Mark published successfully
      await OutboxEventModel.findByIdAndUpdate(claimed._id, {
        $set: {
          status: OutboxStatus.PUBLISHED,
          publishedAt: new Date(),
          lastError: null,
        },
      });

      dispatchedCount++;
    } catch (err: any) {
      const nextRetryCount = claimed.retryCount + 1;
      const backoffMs = Math.min(60000, 1000 * Math.pow(2, nextRetryCount));
      const isFailed = nextRetryCount >= 5;

      logger.warn("[Outbox] Dispatch error for event " + claimed.eventId, {
        error: err.message,
        retryCount: nextRetryCount,
      });

      await OutboxEventModel.findByIdAndUpdate(claimed._id, {
        $set: {
          status: isFailed ? OutboxStatus.FAILED : OutboxStatus.PENDING,
          retryCount: nextRetryCount,
          lastError: err.message || "Unknown dispatch error",
          scheduledFor: new Date(Date.now() + backoffMs),
        },
      });
    }
  }

  return dispatchedCount;
}

/**
 * Handle COMMENT_CREATED outbox dispatch
 */
async function processCommentCreatedEvent(event: OutboxEventDocument): Promise<void> {
  const { notifications, comment, taskId, workspaceId } = event.payload;

  // 1. Queue deterministic BullMQ jobs for each notification recipient
  if (Array.isArray(notifications)) {
    for (const notifData of notifications) {
      const deterministicJobId = `notif-${event.eventId}-${notifData.recipient}`;
      try {
        await notificationQueue.add("send-notification", notifData, {
          jobId: deterministicJobId,
          attempts: 3,
          backoff: { type: "exponential", delay: 1000 },
        });
      } catch (queueErr: any) {
        // If job with deterministic id already exists, it is idempotent
        if (!queueErr.message?.includes("already exists")) {
          throw queueErr;
        }
      }
    }
  }

  // 2. Broadcast live Socket.IO event strictly to the task room
  try {
    const io = getIO();
    if (taskId) {
      io.to(`task:${taskId}`).emit("comment:created", { comment, taskId, workspaceId });
    }
  } catch (socketErr: any) {
    // Socket emit is best-effort for live clients; REST and notifications are source of truth
    logger.debug("[Outbox] Socket emit notice: " + socketErr.message);
  }
}

/**
 * Handle COMMENT_UPDATED outbox dispatch
 */
async function processCommentUpdatedEvent(event: OutboxEventDocument): Promise<void> {
  const { comment, taskId, workspaceId } = event.payload;
  try {
    const io = getIO();
    if (taskId) {
      io.to(`task:${taskId}`).emit("comment:updated", { comment, taskId, workspaceId });
    }
  } catch (err: any) {
    logger.debug("[Outbox] Socket emit notice: " + err.message);
  }
}

/**
 * Handle COMMENT_DELETED outbox dispatch
 */
async function processCommentDeletedEvent(event: OutboxEventDocument): Promise<void> {
  const { commentId, taskId, workspaceId } = event.payload;
  try {
    const io = getIO();
    if (taskId) {
      io.to(`task:${taskId}`).emit("comment:deleted", { commentId, taskId, workspaceId });
    }
  } catch (err: any) {
    logger.debug("[Outbox] Socket emit notice: " + err.message);
  }
}

/**
 * Handle COMMENT_REACTION outbox dispatch
 */
async function processCommentReactionEvent(event: OutboxEventDocument): Promise<void> {
  const { commentId, taskId, workspaceId, reactions, emoji, action, userId } = event.payload;
  try {
    const io = getIO();
    if (taskId) {
      io.to(`task:${taskId}`).emit("comment:reaction", {
        commentId,
        taskId,
        workspaceId,
        reactions,
        emoji,
        action,
        userId,
      });
    }
  } catch (err: any) {
    logger.debug("[Outbox] Socket emit notice: " + err.message);
  }
}
