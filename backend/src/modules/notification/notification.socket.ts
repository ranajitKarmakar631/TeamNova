import { Socket } from "socket.io";
import { getSocketEmitter } from "../chats/socket/socket.instance";
import { logger } from "../../common/utils/logger";

export interface AuthenticatedNotificationSocket extends Socket {
  data: {
    userId: string;
    [key: string]: any;
  };
}

export const sendNotificationViaSocket = (
  userId: string,
  notification: any
): boolean => {
  try {
    const emitter = getSocketEmitter();
    emitter.to(`user:${userId}`).emit("notification:new", notification);
    return true;
  } catch (error) {
    logger.warn("socket_notification_emit_failed", {
      userId,
      event: "notification:new",
      error: (error as Error).message,
    });
    return false;
  }
};

export const sendUnreadCountViaSocket = (
  userId: string,
  unreadCount: number,
  workspaceId?: string | null
): boolean => {
  try {
    const emitter = getSocketEmitter();
    emitter.to(`user:${userId}`).emit("notification:unread_count", {
      unreadCount,
      ...(workspaceId ? { workspaceId } : {}),
    });
    return true;
  } catch (error) {
    logger.warn("socket_notification_emit_failed", {
      userId,
      event: "notification:unread_count",
      error: (error as Error).message,
    });
    return false;
  }
};

export const sendNotificationReadViaSocket = (
  userId: string,
  notificationId: string,
  unreadCount: number,
  workspaceId?: string | null
): boolean => {
  try {
    const emitter = getSocketEmitter();
    emitter.to(`user:${userId}`).emit("notification:read", {
      notificationId,
      unreadCount,
      ...(workspaceId ? { workspaceId } : {}),
    });
    return true;
  } catch (error) {
    logger.warn("socket_notification_emit_failed", {
      userId,
      event: "notification:read",
      error: (error as Error).message,
    });
    return false;
  }
};

export const sendAllNotificationsReadViaSocket = (
  userId: string,
  workspaceId?: string | null
): boolean => {
  try {
    const emitter = getSocketEmitter();
    emitter.to(`user:${userId}`).emit("notification:all_read", {
      unreadCount: 0,
      ...(workspaceId ? { workspaceId } : {}),
    });
    return true;
  } catch (error) {
    logger.warn("socket_notification_emit_failed", {
      userId,
      event: "notification:all_read",
      error: (error as Error).message,
    });
    return false;
  }
};

export const sendNotificationDeletedViaSocket = (
  userId: string,
  notificationId: string,
  unreadCount: number,
  workspaceId?: string | null
): boolean => {
  try {
    const emitter = getSocketEmitter();
    emitter.to(`user:${userId}`).emit("notification:deleted", {
      notificationId,
      unreadCount,
      ...(workspaceId ? { workspaceId } : {}),
    });
    return true;
  } catch (error) {
    logger.warn("socket_notification_emit_failed", {
      userId,
      event: "notification:deleted",
      error: (error as Error).message,
    });
    return false;
  }
};

export const registerNotificationSocketEvents = (
  socket: AuthenticatedNotificationSocket
): void => {
  const userId = socket.data?.userId;
  if (!userId) return;

  socket.on(
    "notification:get_unread",
    async (payload?: { workspaceId?: string }) => {
      try {
        const NotificationModel = (await import("./notification.model")).default;
        const mongoose = (await import("mongoose")).default;
        const filter: Record<string, any> = {
          recipient: userId,
          isRead: false,
        };
        if (
          payload?.workspaceId &&
          mongoose.isValidObjectId(payload.workspaceId)
        ) {
          filter.workspace = new mongoose.Types.ObjectId(payload.workspaceId);
        }
        const count = await NotificationModel.countDocuments(filter);
        socket.emit("notification:unread_count", {
          unreadCount: count,
          ...(payload?.workspaceId ? { workspaceId: payload.workspaceId } : {}),
        });
      } catch (err) {
        console.error("[Socket] Failed to get unread notifications count:", err);
      }
    }
  );

  socket.on(
    "notification:mark_read",
    async (payload: { notificationId: string }) => {
      try {
        if (!payload?.notificationId) return;
        const { notificationService } = await import("./notification.service");
        await notificationService.markAsRead(payload.notificationId, userId);
      } catch (err) {
        console.error(
          "[Socket] Failed to mark notification as read via socket:",
          err
        );
      }
    }
  );

  socket.on(
    "notification:mark_all_read",
    async (payload?: { workspaceId?: string }) => {
      try {
        const { notificationService } = await import("./notification.service");
        await notificationService.markAllAsRead(userId, payload?.workspaceId);
      } catch (err) {
        console.error(
          "[Socket] Failed to mark all notifications as read via socket:",
          err
        );
      }
    }
  );
};
