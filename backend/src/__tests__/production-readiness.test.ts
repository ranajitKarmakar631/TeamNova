import test, { after, afterEach, describe } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import { Duplex } from "node:stream";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { NextFunction, Request, Response } from "express";
import { buildAppConfig, config } from "../config/app.config";
import { escapeRegExp } from "../common/utils/regex";
import { escapeHtml, sanitizeEmailUrl } from "../config/sendMail";
import {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from "../common/utils/jwt";
import { hashRefreshToken } from "../modules/auth/auth.service";
import {
  clearMemoryRateLimiter,
  createRateLimiter,
  securityHeadersMiddleware,
} from "../common/middlewares/security.middleware";
import { errorHandler } from "../common/middlewares/errorHandler.middleware";
import isAuthenticated from "../common/middlewares/isAuthenticated.middleware";
import { BadRequestException, UnauthorizedException } from "../common/utils/appError";
import UserModel from "../modules/user/user.model";
import { canUserManageMeeting, assertCanViewMeeting } from "../modules/meeting/meeting.service";
import { MeetingAudience } from "../modules/meeting/meeting.enum";
import { WorkspaceRoles } from "../common/enums/role.enum";
import { redis } from "../redis/redis.service";
import { closeMeetingReminderQueue } from "../modules/meeting/meeting.queue";
import { closeNotificationQueue } from "../modules/notification/notification.queue";
import { app } from "../index";

function createMockResponse() {
  const headers = new Map<string, string>();
  let statusCode = 200;
  let jsonBody: unknown;

  const res = {
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), String(value));
      return res;
    },
    getHeader(name: string) {
      return headers.get(name.toLowerCase());
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      jsonBody = payload;
      return res;
    },
  } as unknown as Response;

  return {
    res,
    headers,
    getStatus: () => statusCode,
    getBody: () => jsonBody,
  };
}

describe("Production Readiness Suite", () => {
  afterEach(() => {
    clearMemoryRateLimiter();
  });

  after(async () => {
    await Promise.allSettled([
      closeMeetingReminderQueue(),
      closeNotificationQueue(),
    ]);
    redis.disconnect();
  });

  test("buildAppConfig enforces strong production secrets and MONGO_URI", () => {
    assert.throws(
      () =>
        buildAppConfig({
          NODE_ENV: "production",
          MONGO_URI: "",
          SESSION_SECRET: "short",
          JWT_ACCESS_SECRET: "short",
          JWT_REFRESH_SECRET: "short",
        }),
      /Invalid production configuration/
    );

    const validProd = buildAppConfig({
      NODE_ENV: "production",
      PORT: "8080",
      MONGO_URI: "mongodb://mongo:27017/tasknova",
      SESSION_SECRET: "a".repeat(32),
      JWT_ACCESS_SECRET: "b".repeat(32),
      JWT_REFRESH_SECRET: "c".repeat(32),
      FRONTEND_ORIGIN: "https://app.example.com",
    });

    assert.equal(validProd.PORT, "8080");
    assert.equal(validProd.NODE_ENV, "production");
  });

  test("escapeRegExp, escapeHtml, and sanitizeEmailUrl neutralize injection inputs", () => {
    assert.equal(
      escapeRegExp("bug.*+?^${}()|[]\\"),
      "bug\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\"
    );
    assert.equal(
      escapeHtml(`<script>alert("xss&'test'")</script>`),
      "&lt;script&gt;alert(&quot;xss&amp;&#39;test&#39;&quot;)&lt;/script&gt;"
    );
    assert.equal(sanitizeEmailUrl("javascript:alert(1)"), "#");
    assert.equal(sanitizeEmailUrl("data:text/html,hi"), "#");
    assert.equal(
      sanitizeEmailUrl("https://tasknova.example.com/invite?code=123"),
      "https://tasknova.example.com/invite?code=123"
    );
  });

  test("JWT signing injects unique jti claims and verifies distinct secrets", () => {
    const tokenA = signAccessToken({ userId: "user-1" });
    const tokenB = signAccessToken({ userId: "user-1" });
    assert.notEqual(tokenA, tokenB);

    const decodedA = jwt.decode(tokenA) as Record<string, unknown>;
    const decodedB = jwt.decode(tokenB) as Record<string, unknown>;
    assert.ok(typeof decodedA.jti === "string" && decodedA.jti.length > 0);
    assert.notEqual(decodedA.jti, decodedB.jti);

    const verifiedAccess = verifyAccessToken(tokenA);
    assert.equal(verifiedAccess.userId, "user-1");

    const refresh = signRefreshToken({ userId: "user-1" });
    const verifiedRefresh = verifyRefreshToken(refresh);
    assert.equal(verifiedRefresh.userId, "user-1");
    assert.throws(() => verifyRefreshToken(tokenA), UnauthorizedException);
  });

  test("hashRefreshToken produces deterministic SHA-256 hex digest", () => {
    const hash1 = hashRefreshToken("sample-refresh-token");
    const hash2 = hashRefreshToken("sample-refresh-token");
    assert.equal(hash1, hash2);
    assert.equal(hash1.length, 64);
    assert.notEqual(hash1, "sample-refresh-token");
  });

  test("isAuthenticated rejects blacklisted tokens and deactivated accounts", async (t) => {
    const userId = new mongoose.Types.ObjectId().toString();
    const token = signAccessToken({ userId });

    t.mock.method(redis, "get", async () => "revoked");
    const mockRes1 = createMockResponse();
    await new Promise<void>((resolve) => {
      const req = {
        cookies: {},
        headers: { authorization: `Bearer ${token}` },
      } as unknown as Request;
      const next: NextFunction = (err?: unknown) => {
        assert.ok(err instanceof UnauthorizedException);
        resolve();
      };
      isAuthenticated(req, mockRes1.res, next);
    });

    t.mock.restoreAll();
    t.mock.method(redis, "get", async () => null);
    t.mock.method(UserModel, "findById", () => ({
      select: () => ({
        lean: async () => ({
          _id: userId,
          email: "inactive@example.com",
          isActive: false,
        }),
      }),
    }));

    const mockRes2 = createMockResponse();
    await new Promise<void>((resolve) => {
      const req = {
        cookies: {},
        headers: { authorization: `Bearer ${token}` },
      } as unknown as Request;
      const next: NextFunction = (err?: unknown) => {
        assert.ok(err instanceof UnauthorizedException);
        resolve();
      };
      isAuthenticated(req, mockRes2.res, next);
    });
  });

  test("createRateLimiter enforces maxRequests with 429 and Retry-After header", async (t) => {
    t.mock.method(redis, "multi", () => {
      throw new Error("Simulated Redis offline");
    });
    const limiter = createRateLimiter({
      keyPrefix: "test-auth",
      windowSeconds: 60,
      maxRequests: 2,
    });

    const req = { ip: "127.0.0.1" } as unknown as Request;

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const { res, headers } = createMockResponse();
      let passed = false;
      await limiter(req, res, () => {
        passed = true;
      });
      assert.equal(passed, true);
      assert.equal(headers.get("x-ratelimit-limit"), "2");
      assert.equal(headers.get("x-ratelimit-remaining"), String(2 - attempt));
    }

    const blocked = createMockResponse();
    let blockedPassed = false;
    await limiter(req, blocked.res, () => {
      blockedPassed = true;
    });
    assert.equal(blockedPassed, false);
    assert.equal(blocked.getStatus(), 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  });

  test("securityHeadersMiddleware sets defensive security headers", () => {
    const { res, headers } = createMockResponse();
    let nextCalled = false;
    securityHeadersMiddleware(
      { secure: true, headers: {} } as unknown as Request,
      res,
      () => {
        nextCalled = true;
      }
    );

    assert.equal(nextCalled, true);
    assert.equal(headers.get("x-content-type-options"), "nosniff");
    assert.equal(headers.get("x-frame-options"), "DENY");
    assert.equal(
      headers.get("content-security-policy"),
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    );
    assert.equal(
      headers.get("strict-transport-security"),
      "max-age=31536000; includeSubDomains"
    );
  });

  test("errorHandler maps domain/db/jwt errors and redacts 500 messages in production", () => {
    const req = {
      method: "GET",
      path: "/test",
      requestId: "req-123",
    } as unknown as Request;
    const noopNext = (() => undefined) as NextFunction;

    const badReqRes = createMockResponse();
    errorHandler(new BadRequestException("Bad input"), req, badReqRes.res, noopNext);
    assert.equal(badReqRes.getStatus(), 400);
    assert.equal((badReqRes.getBody() as Record<string, unknown>).requestId, "req-123");

    const castRes = createMockResponse();
    errorHandler(
      Object.assign(new Error("Cast failed"), { name: "CastError", path: "_id" }),
      req,
      castRes.res,
      noopNext
    );
    assert.equal(castRes.getStatus(), 400);

    const dupRes = createMockResponse();
    errorHandler(Object.assign(new Error("Dup"), { code: 11000 }), req, dupRes.res, noopNext);
    assert.equal(dupRes.getStatus(), 409);

    const jwtRes = createMockResponse();
    errorHandler(
      Object.assign(new Error("Bad JWT"), { name: "TokenExpiredError" }),
      req,
      jwtRes.res,
      noopNext
    );
    assert.equal(jwtRes.getStatus(), 401);

    const prevEnv = config.NODE_ENV;
    try {
      (config as { NODE_ENV: string }).NODE_ENV = "production";
      const prodErrRes = createMockResponse();
      errorHandler(new Error("Sensitive DB string leaked"), req, prodErrRes.res, noopNext);
      assert.equal(prodErrRes.getStatus(), 500);
      assert.equal((prodErrRes.getBody() as Record<string, unknown>).error, undefined);
    } finally {
      (config as { NODE_ENV: string }).NODE_ENV = prevEnv;
    }
  });

  test("meeting RBAC helpers enforce audience privacy and organizer boundaries", async () => {
    const organizerId = new mongoose.Types.ObjectId();
    const otherManagerId = new mongoose.Types.ObjectId();
    const privateMeeting = {
      organizerId,
      coOrganizerIds: [],
      audience: MeetingAudience.CUSTOM,
      workspaceId: new mongoose.Types.ObjectId(),
    } as any;

    assert.equal(
      canUserManageMeeting(privateMeeting, otherManagerId.toString(), WorkspaceRoles.MANAGER),
      false
    );
    assert.equal(
      canUserManageMeeting(privateMeeting, otherManagerId.toString(), WorkspaceRoles.ADMIN),
      true
    );
    assert.equal(
      canUserManageMeeting(privateMeeting, organizerId.toString(), WorkspaceRoles.EMPLOYEE),
      true
    );

    const teamMeeting = {
      ...privateMeeting,
      audience: MeetingAudience.TEAM,
    };
    assert.equal(
      canUserManageMeeting(teamMeeting, otherManagerId.toString(), WorkspaceRoles.MANAGER),
      true
    );

    await assert.doesNotReject(() =>
      assertCanViewMeeting(
        privateMeeting,
        privateMeeting.workspaceId.toString(),
        organizerId.toString(),
        WorkspaceRoles.EMPLOYEE
      )
    );
  });

  test("Express app mounts /health/live, /api/v1, and legacy /api paths with correlation headers", async () => {
    const invokeExpressApp = async (
      method: string,
      url: string,
      headers: Record<string, string> = {}
    ) => {
      const socket = new Duplex({
        read() {
          this.push(null);
        },
        write(_chunk, _encoding, cb) {
          cb();
        },
      }) as unknown as net.Socket;
      Object.assign(socket, { remoteAddress: "127.0.0.1", encrypted: false });

      const req = new http.IncomingMessage(socket);
      req.method = method;
      req.url = url;
      req.headers = { host: "127.0.0.1", ...headers };
      req.push(null);

      const res = new http.ServerResponse(req);
      const chunks: Buffer[] = [];
      const origWrite = res.write.bind(res);
      const origEnd = res.end.bind(res);

      res.write = ((chunk: unknown, encoding?: BufferEncoding, cb?: (error: Error | null | undefined) => void) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        return origWrite(chunk, encoding as any, cb);
      }) as typeof res.write;

      return await new Promise<{
        status: number;
        headers: http.OutgoingHttpHeaders;
        body: unknown;
      }>((resolve, reject) => {
        res.end = ((chunk?: unknown, encoding?: BufferEncoding, cb?: () => void) => {
          if (chunk && typeof chunk !== "function") {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
          }
          return origEnd(chunk as any, encoding as any, cb);
        }) as typeof res.end;

        res.on("finish", () => {
          const raw = Buffer.concat(chunks).toString("utf8");
          let parsed: unknown = raw;
          try {
            parsed = raw ? JSON.parse(raw) : null;
          } catch {
            // Keep raw text when response isn't JSON
          }
          resolve({
            status: res.statusCode,
            headers: res.getHeaders(),
            body: parsed,
          });
        });

        (app as unknown as (
          r: http.IncomingMessage,
          s: http.ServerResponse,
          done: (err?: unknown) => void
        ) => void)(req, res, (err?: unknown) => {
          if (err) reject(err);
        });
      });
    };

    const liveRes = await invokeExpressApp("GET", "/health/live", {
      "x-request-id": "probe-req-1",
    });
    assert.equal(liveRes.status, 200);
    assert.equal(liveRes.headers["x-request-id"], "probe-req-1");
    assert.equal(liveRes.headers["x-frame-options"], "DENY");

    const legacyLive = await invokeExpressApp("GET", "/api/health/live");
    assert.equal(legacyLive.status, 200);

    const v1Protected = await invokeExpressApp("GET", "/api/v1/workspaces/all");
    assert.equal(v1Protected.status, 401);

    const legacyProtected = await invokeExpressApp("GET", "/api/workspace/all");
    assert.equal(legacyProtected.status, 401);
  });
});
