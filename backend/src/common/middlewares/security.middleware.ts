import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import { redis } from "../../redis/redis.service";
import { logger } from "../utils/logger";

export interface AuthenticatedRequest extends Request {
  requestId?: string;
}

/**
 * Attaches standard defensive HTTP security headers without external dependencies.
 */
export function securityHeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
  );
  if (
    process.env.NODE_ENV === "production" ||
    req.secure ||
    req.headers["x-forwarded-proto"] === "https"
  ) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  }
  next();
}

/**
 * Assigns a correlation ID (`X-Request-Id`) to every request and logs completion
 * status and latency as structured JSON.
 */
export function requestCorrelationMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const incomingId = req.header("x-request-id");
  const requestId =
    incomingId && /^[a-zA-Z0-9._-]{1,64}$/.test(incomingId)
      ? incomingId
      : crypto.randomUUID();

  (req as AuthenticatedRequest).requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const logMeta = {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      ip: req.ip,
    };

    if (res.statusCode >= 500) {
      logger.error("http_request", logMeta);
    } else if (res.statusCode >= 400) {
      logger.warn("http_request", logMeta);
    } else if (req.originalUrl !== "/health" && !req.originalUrl.startsWith("/health/")) {
      logger.info("http_request", logMeta);
    }
  });

  next();
}

export interface RateLimitOptions {
  keyPrefix: string;
  windowSeconds: number;
  maxRequests: number;
  keyGenerator?: (req: Request) => string;
  message?: string;
}

const memoryWindows = new Map<string, { count: number; expiresAt: number }>();

/**
 * Clears in-memory fallback rate-limit counters (for deterministic tests).
 */
export function clearMemoryRateLimiter(): void {
  memoryWindows.clear();
}

/**
 * Redis-backed fixed-window rate limiter with in-memory fallback when Redis is unavailable.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const {
    keyPrefix,
    windowSeconds,
    maxRequests,
    keyGenerator = (req) => req.ip || "unknown",
    message = "Too many requests. Please try again later.",
  } = options;

  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const subject = keyGenerator(req);
    const key = `ratelimit:${keyPrefix}:${subject}`;

    let count = 0;
    let ttl = windowSeconds;

    try {
      if (redis.status === "ready") {
        const pipeline = redis.multi();
        pipeline.incr(key);
        pipeline.ttl(key);
        const results = await pipeline.exec();
        count = Number(results?.[0]?.[1] ?? 1);
        const currentTtl = Number(results?.[1]?.[1] ?? -1);
        if (currentTtl < 0) {
          await redis.expire(key, windowSeconds);
          ttl = windowSeconds;
        } else {
          ttl = currentTtl;
        }
      } else {
        throw new Error("Redis not ready");
      }
    } catch {
      const now = Date.now();
      const existing = memoryWindows.get(key);
      if (!existing || existing.expiresAt <= now) {
        memoryWindows.set(key, {
          count: 1,
          expiresAt: now + windowSeconds * 1000,
        });
        count = 1;
        ttl = windowSeconds;
      } else {
        existing.count += 1;
        count = existing.count;
        ttl = Math.max(1, Math.ceil((existing.expiresAt - now) / 1000));
      }
    }

    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader(
      "X-RateLimit-Remaining",
      String(Math.max(0, maxRequests - count))
    );
    res.setHeader("X-RateLimit-Reset", String(ttl));

    if (count > maxRequests) {
      res.setHeader("Retry-After", String(ttl));
      res.status(429).json({
        message,
        errorCode: "RATE_LIMIT_EXCEEDED",
      });
      return;
    }

    next();
  };
}

