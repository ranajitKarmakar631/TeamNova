import { Server as HttpServer } from "http";
import { Server as SocketIoServer } from "socket.io";
import SocketService from "./socketService";
import { redis } from "../../../redis/redis.service";
import { socketAuthMiddleware } from "./socket.middleware";
import { config } from "../../../config/app.config";

let io: SocketIoServer | null = null;
let service: SocketService | null = null;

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

export const getSocketService = (): SocketService => {
  if (!service) {
    throw new Error("SocketService not initialized");
  }
  return service;
};

export const closeSocket = async (): Promise<void> => {
  if (!io) return;
  await new Promise<void>((resolve) => {
    io!.close(() => resolve());
  });
  io = null;
  service = null;
};
