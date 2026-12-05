import { Server as HttpServer } from "http";
import { Server as SocketIoServer } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { Emitter } from "@socket.io/redis-emitter";
import type Redis from "ioredis";
import SocketService from "./socketService";
import { redis } from "../../../redis/redis.service";
import { socketAuthMiddleware } from "./socket.middleware";
import { config } from "../../../config/app.config";
import { logger } from "../../../common/utils/logger";

let io: SocketIoServer | null = null;
let service: SocketService | null = null;
let pubClient: Redis | null = null;
let subClient: Redis | null = null;
let emitter: Emitter | null = null;

function getAllowedOrigins(): string[] {
  const raw =
    config.FRONTEND_ORIGIN ||
    process.env.FRONTEND_URL ||
    "http://localhost:3000";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const initSocket = (httpServer: HttpServer) => {
  const allowedOrigins = getAllowedOrigins();
  io = new SocketIoServer(httpServer, {
    cors: {
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      credentials: true,
    },
  });

  // Wire Redis Pub/Sub adapter so multi-instance APIs and standalone workers share rooms
  pubClient = redis.duplicate();
  subClient = redis.duplicate();
  pubClient.on("error", (err) => logger.error("socket_redis_pub_error", { error: err.message }));
  subClient.on("error", (err) => logger.error("socket_redis_sub_error", { error: err.message }));
  io.adapter(createAdapter(pubClient, subClient));

  io.use(socketAuthMiddleware);

  service = new SocketService(io, redis);
  service.initialize();

  return { io, service };
};

export const getIO = (): SocketIoServer => {
  if (!io) {
    throw new Error("Socket.io not initialized");
  }
  return io;
};

/**
 * Returns the in-process Socket.IO server when running in an API process,
 * or a Redis-backed @socket.io/redis-emitter when running in standalone workers.
 */
export const getSocketEmitter = (): SocketIoServer | Emitter => {
  if (io) {
    return io;
  }
  if (!emitter) {
    emitter = new Emitter(redis);
  }
  return emitter;
};

export const closeSocketEmitter = (): void => {
  emitter = null;
};

export const getSocketService = (): SocketService => {
  if (!service) {
    throw new Error("SocketService not initialized");
  }
  return service;
};

export const closeSocket = async (): Promise<void> => {
  if (io) {
    await new Promise<void>((resolve) => {
      io!.close(() => resolve());
    });
  }
  await Promise.allSettled([
    pubClient ? pubClient.quit() : Promise.resolve(),
    subClient ? subClient.quit() : Promise.resolve(),
  ]);
  io = null;
  service = null;
  pubClient = null;
  subClient = null;
  emitter = null;
};
