import mongoose from "mongoose";
import type { Server, Socket } from "socket.io";
import type Redis from "ioredis";
import { registerNotificationSocketEvents } from "../../notification/notification.socket";
import MemberModel from "../../member/member.model";
import { getMemberRoleInWorkspace } from "../../member/member.service";
import { assertProjectReadAccess } from "../../project/project.service";
import TaskModel from "../../task/task.model";
import Chat from "../chats/chat.model";
import { REDIS_KEYS } from "../../../redis/redis.keys";
import { logger } from "../../../common/utils/logger";

const PRESENCE_TTL_SECONDS = 86400; // 24h failsafe so crashed nodes never leave stale online entries

export interface SocketData {
  userId: string;
  workspaceIds?: string[];
}

export interface AuthenticatedSocket extends Socket {
  data: SocketData;
}

export interface ConversationPayload {
  conversationId: string;
}

export interface SendMessagePayload extends ConversationPayload {
  messageId: string;
  content: string;
}

export interface TypingPayload extends ConversationPayload {
  isTyping: boolean;
}

export default class SocketService {
  constructor(
    private readonly io: Server,
    private readonly redis: Redis
  ) {}

  public initialize(): void {
    this.io.on("connection", (socket) => {
      void this.handleConnection(socket as AuthenticatedSocket);
    });
  }

  private async handleConnection(socket: AuthenticatedSocket): Promise<void> {
    const userId = socket.data?.userId;

    if (!userId) {
      logger.warn("socket_connection_rejected", { socketId: socket.id });
      socket.disconnect(true);
      return;
    }

    try {
      const memberships = await MemberModel.find({ userId }).select(
        "workspaceId"
      );
      const workspaceIds = Array.from(
        new Set(memberships.map((m) => m.workspaceId.toString()))
      );
      socket.data.workspaceIds = workspaceIds;

      // 1. Add user socket mapping & mark online within each shared workspace
      await this.addUserSocket(userId, socket.id, workspaceIds);

      // 2. Join user room & tenant-scoped workspace rooms
      await socket.join(`user:${userId}`);
      for (const wsId of workspaceIds) {
        await socket.join(`workspace:${wsId}`);
      }

      logger.info("socket_user_connected", {
        userId,
        socketId: socket.id,
        workspaceCount: workspaceIds.length,
      });

      // 3. Broadcast online status ONLY to shared workspace rooms (multi-tenant isolation)
      for (const wsId of workspaceIds) {
        this.io
          .to(`workspace:${wsId}`)
          .emit("user:online", { userId, workspaceId: wsId });
      }

      // 4. Register event handlers
      this.registerEvents(socket);
    } catch (error) {
      logger.error("socket_connection_error", { userId, error });
      socket.disconnect(true);
    }
  }

  private registerEvents(socket: AuthenticatedSocket): void {
    socket.on("conversation:join", (payload: ConversationPayload) => {
      void this.joinConversation(socket, payload);
    });

    socket.on("message:send", (payload: SendMessagePayload) => {
      void this.sendMessage(socket, payload);
    });

    socket.on("typing", (payload: TypingPayload) => {
      void this.handleTyping(socket, payload);
    });

    socket.on("message:read", (payload: ConversationPayload) => {
      void this.handleMessageRead(socket, payload);
    });

    socket.on("task:join", async (payload: { taskId: string; workspaceId: string }) => {
      try {
        if (!payload?.taskId || !payload?.workspaceId) return;
        if (
          !mongoose.isValidObjectId(payload.taskId) ||
          !mongoose.isValidObjectId(payload.workspaceId)
        ) {
          return;
        }
        const userId = socket.data?.userId;
        if (!userId) return;

        // Verify live workspace membership (prevents stale socket.data after removal)
        const { role } = await getMemberRoleInWorkspace(userId, payload.workspaceId);
        const task = await TaskModel.findOne({
          _id: payload.taskId,
          workspace: payload.workspaceId,
        })
          .select("project")
          .lean();

        if (!task) return;

        if (task.project) {
          await assertProjectReadAccess(
            payload.workspaceId,
            task.project.toString(),
            userId,
            role
          );
        }

        await socket.join(`task:${payload.taskId}`);
      } catch (err: any) {
        logger.debug("[Socket] task:join error: " + err.message);
      }
    });

    socket.on("task:leave", async (payload: { taskId: string }) => {
      if (payload?.taskId) {
        await socket.leave(`task:${payload.taskId}`);
      }
    });

    socket.on("disconnect", () => {
      void this.handleDisconnect(socket);
    });

    // Register notification events
    registerNotificationSocketEvents(socket);
  }

  private async addUserSocket(
    userId: string,
    socketId: string,
    workspaceIds: string[]
  ): Promise<void> {
    const pipeline = this.redis.pipeline();
    const userSocketsKey = `user:${userId}:sockets`;
    pipeline.sadd(userSocketsKey, socketId);
    pipeline.expire(userSocketsKey, PRESENCE_TTL_SECONDS);

    for (const wsId of workspaceIds) {
      const wsPresenceKey = REDIS_KEYS.WORKSPACE_ONLINE_USERS(wsId);
      pipeline.sadd(wsPresenceKey, userId);
      pipeline.expire(wsPresenceKey, PRESENCE_TTL_SECONDS);
    }
    await pipeline.exec();
  }

  private async isConversationParticipant(
    conversationId: string,
    userId: string
  ): Promise<boolean> {
    if (
      !mongoose.isValidObjectId(conversationId) ||
      !mongoose.isValidObjectId(userId)
    ) {
      return false;
    }
    const exists = await Chat.exists({
      _id: conversationId,
      isActive: true,
      participants: {
        $elemMatch: {
          userId: new mongoose.Types.ObjectId(userId),
          isActive: true,
        },
      },
    });
    return Boolean(exists);
  }

  private async joinConversation(
    socket: AuthenticatedSocket,
    payload: ConversationPayload
  ): Promise<void> {
    const conversationId = payload?.conversationId;
    const userId = socket.data?.userId;
    if (!conversationId || !userId) return;

    const authorized = await this.isConversationParticipant(
      conversationId,
      userId
    );
    if (!authorized) {
      socket.emit("message:error", {
        message: "Not authorized to join this conversation",
      });
      return;
    }

    await socket.join(`conversation:${conversationId}`);
  }

  private async sendMessage(
    socket: AuthenticatedSocket,
    payload: SendMessagePayload
  ): Promise<void> {
    const { conversationId, messageId, content } = payload || {};
    const userId = socket.data?.userId;

    if (!conversationId || !messageId || !content?.trim() || !userId) {
      socket.emit("message:error", {
        message: "Invalid message payload",
      });
      return;
    }

    const authorized = await this.isConversationParticipant(
      conversationId,
      userId
    );
    if (!authorized) {
      socket.emit("message:error", {
        message: "Not authorized to send messages to this conversation",
      });
      return;
    }

    this.io.to(`conversation:${conversationId}`).emit("message:new", {
      messageId,
      conversationId,
      senderId: userId,
      content: content.trim(),
      createdAt: new Date().toISOString(),
    });
  }

  private async handleTyping(
    socket: AuthenticatedSocket,
    payload: TypingPayload
  ): Promise<void> {
    const { conversationId, isTyping } = payload || {};
    const userId = socket.data?.userId;
    if (!conversationId || !userId) return;

    if (!socket.rooms.has(`conversation:${conversationId}`)) {
      return;
    }

    socket.to(`conversation:${conversationId}`).emit("typing", {
      conversationId,
      userId,
      isTyping: Boolean(isTyping),
    });
  }

  private async handleMessageRead(
    socket: AuthenticatedSocket,
    payload: ConversationPayload
  ): Promise<void> {
    const conversationId = payload?.conversationId;
    const userId = socket.data?.userId;
    if (!conversationId || !userId) return;

    if (!socket.rooms.has(`conversation:${conversationId}`)) {
      return;
    }

    socket.to(`conversation:${conversationId}`).emit("message:read", {
      conversationId,
      userId,
      readAt: new Date().toISOString(),
    });
  }

  private async handleDisconnect(socket: AuthenticatedSocket): Promise<void> {
    const userId = socket.data?.userId;
    if (!userId) return;

    try {
      const userSocketsKey = `user:${userId}:sockets`;
      await this.redis.srem(userSocketsKey, socket.id);

      const activeConnections = await this.redis.scard(userSocketsKey);

      logger.info("socket_user_disconnected", {
        userId,
        socketId: socket.id,
        remainingConnections: activeConnections,
      });

      if (activeConnections === 0) {
        const workspaceIds = socket.data.workspaceIds || [];
        if (workspaceIds.length > 0) {
          const pipeline = this.redis.pipeline();
          for (const wsId of workspaceIds) {
            pipeline.srem(REDIS_KEYS.WORKSPACE_ONLINE_USERS(wsId), userId);
          }
          await pipeline.exec();

          for (const wsId of workspaceIds) {
            this.io
              .to(`workspace:${wsId}`)
              .emit("user:offline", { userId, workspaceId: wsId });
          }
        }
      }
    } catch (error) {
      logger.error("socket_disconnect_cleanup_error", { userId, error });
    }
  }

  public async getOnlineUsers(workspaceId?: string): Promise<string[]> {
    if (!workspaceId) return [];
    return this.redis.smembers(REDIS_KEYS.WORKSPACE_ONLINE_USERS(workspaceId));
  }
}
