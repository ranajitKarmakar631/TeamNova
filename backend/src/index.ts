import "dotenv/config";
import { createServer } from "http";
import express, { Request, Response } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";

import { config } from "./config/app.config";
import connectDatabase, { disconnectDatabase } from "./config/database.config";
import { errorHandler } from "./common/middlewares/errorHandler.middleware";
import { HTTPSTATUS } from "./config/http.config";
import { asyncHandler } from "./common/middlewares/asyncHandler.middleware";
import isAuthenticated from "./common/middlewares/isAuthenticated.middleware";
import {
  createRateLimiter,
  requestCorrelationMiddleware,
  securityHeadersMiddleware,
} from "./common/middlewares/security.middleware";
import { logger } from "./common/utils/logger";

import { authRoutes } from "./modules/auth";
import { userRoutes } from "./modules/user";
import { workspaceRoutes } from "./modules/workspace";
import { memberRoutes } from "./modules/member";
import { projectRoutes } from "./modules/project";
import { taskRoutes } from "./modules/task";
import { commentRoutes } from "./modules/comment";
import { inviteRoutes } from "./modules/invite";
import { associationRoutes } from "./modules/association";
import teamRoute from "./modules/teams/teams.router";
import {
  notificationRoutes,
  initNotificationWorker,
  closeNotificationWorker,
  closeNotificationQueue,
} from "./modules/notification";
import {
  meetingRoutes,
  initMeetingWorker,
  closeMeetingWorker,
  closeMeetingReminderQueue,
} from "./modules/meeting";
import {
  startOutboxDispatcher,
  stopOutboxDispatcher,
} from "./modules/outbox";
import {
  closeMailQueue,
  closeMailWorker,
  initMailWorker,
  resetMailTransporter,
  startMailOutboxSweeper,
  stopMailOutboxSweeper,
} from "./modules/mail";

import { redis } from "./redis/redis.service";
import { closeSocket, initSocket } from "./modules/chats/socket/socket.instance";

export const app = express();
const server = createServer(app);

const BASE_PATH = config.BASE_PATH;

if (config.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// --------------------------------------------------
// Express global middlewares & security hardening
// --------------------------------------------------

app.use(securityHeadersMiddleware);
app.use(requestCorrelationMiddleware);
app.use(express.json({ limit: "256kb" }));
app.use(express.urlencoded({ extended: true, limit: "256kb" }));
app.use(cookieParser());

const allowedOrigins = config.FRONTEND_ORIGIN.split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  }),
);

const apiRateLimiter = createRateLimiter({
  keyPrefix: "api",
  windowSeconds: 60,
  maxRequests: Number(
    process.env.API_RATE_LIMIT_MAX ??
    (config.NODE_ENV === "production" ? 300 : 1200)
  ),
});

// --------------------------------------------------
// Health & readiness probes
// --------------------------------------------------

app.get(
  "/",
  asyncHandler(async (_req: Request, res: Response) => {
    return res.status(HTTPSTATUS.OK).json({
      message: "Server is healthy and running",
    });
  })
);

app.get(["/health/live", "/api/health/live"], (_req: Request, res: Response) => {
  res.status(HTTPSTATUS.OK).json({
    status: "ok",
    uptime: Math.floor(process.uptime()),
  });
});

app.get(
  ["/health/ready", "/api/health/ready"],
  asyncHandler(async (_req: Request, res: Response) => {
    const mongoReady = mongoose.connection.readyState === 1;
    let redisReady = false;
    try {
      redisReady = (await redis.ping()) === "PONG";
    } catch {
      redisReady = false;
    }

    if (!mongoReady || !redisReady) {
      return res.status(HTTPSTATUS.SERVICE_UNAVAILABLE).json({
        status: "degraded",
        dependencies: { mongoReady, redisReady },
      });
    }

    return res.status(HTTPSTATUS.OK).json({
      status: "ready",
      dependencies: { mongoReady, redisReady },
    });
  })
);

// --------------------------------------------------
// API routes (supports both /api and /api/v1 prefixes)
// --------------------------------------------------

function mountApiRoutes(prefix: string): void {
  app.use(`${prefix}/auth`, authRoutes);

  // Primary plural mounts
  app.use(`${prefix}/users`, apiRateLimiter, isAuthenticated, userRoutes);
  app.use(`${prefix}/workspaces`, apiRateLimiter, isAuthenticated, workspaceRoutes);
  app.use(`${prefix}/members`, apiRateLimiter, isAuthenticated, memberRoutes);
  app.use(`${prefix}/projects`, apiRateLimiter, isAuthenticated, projectRoutes);
  app.use(`${prefix}/tasks`, apiRateLimiter, isAuthenticated, taskRoutes);
  app.use(`${prefix}/comments`, apiRateLimiter, isAuthenticated, commentRoutes);
  app.use(`${prefix}/invites`, apiRateLimiter, inviteRoutes);
  app.use(`${prefix}/associations`, apiRateLimiter, isAuthenticated, associationRoutes);
  app.use(`${prefix}/teams`, apiRateLimiter, isAuthenticated, teamRoute);
  app.use(`${prefix}/notifications`, apiRateLimiter, isAuthenticated, notificationRoutes);
  app.use(`${prefix}/meetings`, apiRateLimiter, isAuthenticated, meetingRoutes);

  // Backward-compatible singular mounts
  app.use(`${prefix}/user`, apiRateLimiter, isAuthenticated, userRoutes);
  app.use(`${prefix}/workspace`, apiRateLimiter, isAuthenticated, workspaceRoutes);
  app.use(`${prefix}/member`, apiRateLimiter, isAuthenticated, memberRoutes);
  app.use(`${prefix}/project`, apiRateLimiter, isAuthenticated, projectRoutes);
  app.use(`${prefix}/task`, apiRateLimiter, isAuthenticated, taskRoutes);
  app.use(`${prefix}/comment`, apiRateLimiter, isAuthenticated, commentRoutes);
  app.use(`${prefix}/invite`, apiRateLimiter, inviteRoutes);
  app.use(`${prefix}/association`, apiRateLimiter, isAuthenticated, associationRoutes);
  app.use(`${prefix}/team`, apiRateLimiter, isAuthenticated, teamRoute);
  app.use(`${prefix}/notification`, apiRateLimiter, isAuthenticated, notificationRoutes);
  app.use(`${prefix}/meeting`, apiRateLimiter, isAuthenticated, meetingRoutes);
}

mountApiRoutes(BASE_PATH);
if (BASE_PATH !== "/api/v1") {
  mountApiRoutes("/api/v1");
}

// --------------------------------------------------
// Global error handler
// --------------------------------------------------

app.use(errorHandler);

// --------------------------------------------------
// Start application
// --------------------------------------------------

const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();

    const redisStatus = await redis.ping();
    if (redisStatus !== "PONG") {
      throw new Error("Redis health check failed");
    }
    logger.info("redis_connected");

    initSocket(server);

    if (process.env.RUN_IN_PROCESS_WORKERS !== "false") {
      initNotificationWorker();
      initMeetingWorker();
      initMailWorker();
      startMailOutboxSweeper();
      startOutboxDispatcher();
    }

    server.listen(config.PORT, () => {
      logger.info("server_listening", {
        port: config.PORT,
        nodeEnv: config.NODE_ENV,
      });
    });
  } catch (error) {
    logger.error("server_startup_failed", { error });
    process.exit(1);
  }
};

const gracefulShutdown = async (signal: string): Promise<void> => {
  logger.info("graceful_shutdown_started", { signal });

  const forceExitTimer = setTimeout(() => {
    logger.error("graceful_shutdown_timeout");
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    await closeSocket().catch(() => undefined);

    if (server.listening) {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    }

    stopOutboxDispatcher();
    stopMailOutboxSweeper();
    await Promise.allSettled([
      closeMeetingWorker(),
      closeNotificationWorker(),
      closeMailWorker(),
    ]);
    await Promise.allSettled([
      closeMeetingReminderQueue(),
      closeNotificationQueue(),
      closeMailQueue(),
    ]);
    resetMailTransporter();
    await redis.quit().catch(() => undefined);
    await disconnectDatabase();
    process.exit(0);
  } catch (error) {
    logger.error("graceful_shutdown_failed", { error });
    process.exit(1);
  }
};

process.on("SIGINT", () => void gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => void gracefulShutdown("SIGTERM"));

if (require.main === module) {
  void startServer();
}
