import crypto from "crypto";
import UserModel from "../user/user.model";
import AccountModel from "./account.model";
import RefreshSessionModel from "./refresh-session.model";
import { ProviderEnum } from "./account-provider.enum";
import {
  BadRequestException,
  UnauthorizedException,
} from "../../common/utils/appError";
import {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from "../../common/utils/jwt";
import { runInTransaction } from "../../common/utils/transaction";
import { deleteCache, redis } from "../../redis/redis.service";
import { REDIS_KEYS, REDIS_TTL } from "../../redis/redis.keys";
import { logger } from "../../common/utils/logger";

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface SessionClientMeta {
  userAgent?: string | null;
  ipAddress?: string | null;
}

/**
 * Hashes an opaque or JWT refresh token with SHA-256 before persistence so DB
 * dumps cannot be replayed directly into `/auth/refresh`.
 */
export function hashRefreshToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function createRefreshSession(
  userId: string,
  refreshToken: string,
  tokenFamily: string,
  meta?: SessionClientMeta
) {
  const tokenHash = hashRefreshToken(refreshToken);
  return RefreshSessionModel.create({
    userId,
    tokenHash,
    tokenFamily,
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    userAgent: meta?.userAgent ?? null,
    ipAddress: meta?.ipAddress ?? null,
  });
}

export const registerUserService = async (
  body: {
    email: string;
    name: string;
    password: string;
  },
  meta?: SessionClientMeta
) => {
  const { email, name, password } = body;
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await UserModel.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new BadRequestException("Email already exists");
  }

  let savedUserId = "";
  let sanitizedUser: any;
  let accessToken = "";
  let refreshToken = "";

  await runInTransaction(async (session) => {
    const user = new UserModel({
      email: normalizedEmail,
      name,
      password,
      lastLogin: new Date(),
    });
    await user.save({ session });

    savedUserId = user._id.toString();
    sanitizedUser = user.omitPassword();

    const account = new AccountModel({
      userId: user._id,
      provider: ProviderEnum.EMAIL,
      providerId: normalizedEmail,
      refreshToken: null,
      tokenExpiry: null,
    });
    await account.save({ session });

    accessToken = signAccessToken({ userId: savedUserId });
    refreshToken = signRefreshToken({ userId: savedUserId });

    const tokenFamily = crypto.randomUUID();
    await RefreshSessionModel.create(
      [
        {
          userId: user._id,
          tokenHash: hashRefreshToken(refreshToken),
          tokenFamily,
          expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
          userAgent: meta?.userAgent ?? null,
          ipAddress: meta?.ipAddress ?? null,
        },
      ],
      session ? { session } : undefined
    );
  });

  return {
    user: sanitizedUser,
    accessToken,
    refreshToken,
  };
};

export const verifyUserService = async ({
  email,
  password,
  provider = ProviderEnum.EMAIL,
}: {
  email: string;
  password: string;
  provider?: string;
}) => {
  const normalizedEmail = email.trim().toLowerCase();

  const account = await AccountModel.findOne({
    provider,
    providerId: normalizedEmail,
  });
  if (!account) {
    throw new UnauthorizedException("Invalid email or password");
  }

  const user = await UserModel.findOne({ email: normalizedEmail }).select(
    "+password"
  );
  if (!user) {
    throw new UnauthorizedException("Invalid email or password");
  }

  if (user.isActive === false) {
    throw new UnauthorizedException(
      "Your account has been deactivated. Contact an administrator."
    );
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new UnauthorizedException("Invalid email or password");
  }

  return user;
};

export const loginUserService = async (
  {
    email,
    password,
  }: {
    email: string;
    password: string;
  },
  meta?: SessionClientMeta
) => {
  const user = await verifyUserService({ email, password });

  user.lastLogin = new Date();
  await user.save();

  const userId = user._id.toString();
  const accessToken = signAccessToken({ userId });
  const refreshToken = signRefreshToken({ userId });
  const tokenFamily = crypto.randomUUID();

  await createRefreshSession(userId, refreshToken, tokenFamily, meta);

  // Clear legacy single-token field on Account if still present
  await AccountModel.updateOne(
    { userId: user._id, provider: ProviderEnum.EMAIL },
    { $set: { refreshToken: null, tokenExpiry: null } }
  );

  // Ensure stale cached profile/session reflects fresh lastLogin & active state
  await deleteCache(
    REDIS_KEYS.USER_SESSION(userId),
    REDIS_KEYS.USER_PROFILE(userId)
  );

  return {
    user: user.omitPassword(),
    accessToken,
    refreshToken,
  };
};

export const refreshTokenService = async (
  refreshToken: string,
  meta?: SessionClientMeta
) => {
  if (!refreshToken) {
    throw new UnauthorizedException("Refresh token is required");
  }

  const decoded = verifyRefreshToken(refreshToken);
  const incomingHash = hashRefreshToken(refreshToken);
  const now = new Date();

  const user = await UserModel.findById(decoded.userId).select("-password");
  if (!user || user.isActive === false) {
    await RefreshSessionModel.updateMany(
      { userId: decoded.userId, revokedAt: null },
      { $set: { revokedAt: now } }
    );
    throw new UnauthorizedException("User account is invalid or deactivated");
  }

  const newAccessToken = signAccessToken({ userId: user._id.toString() });
  const newRefreshToken = signRefreshToken({ userId: user._id.toString() });
  const newHash = hashRefreshToken(newRefreshToken);

  // Atomically consume active refresh session (prevents race-condition replay)
  const rotatedSession = await RefreshSessionModel.findOneAndUpdate(
    {
      tokenHash: incomingHash,
      userId: user._id,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        revokedAt: now,
        replacedByHash: newHash,
      },
    },
    { new: false }
  );

  if (!rotatedSession) {
    // Detect replay of an already-rotated token and revoke the entire session family
    const existing = await RefreshSessionModel.findOne({
      tokenHash: incomingHash,
    });
    if (existing) {
      logger.warn("refresh_token_reuse_detected", {
        userId: user._id.toString(),
        tokenFamily: existing.tokenFamily,
      });
      await RefreshSessionModel.updateMany(
        { tokenFamily: existing.tokenFamily, revokedAt: null },
        { $set: { revokedAt: now } }
      );
    }
    throw new UnauthorizedException("Invalid or revoked refresh token");
  }

  await createRefreshSession(
    user._id.toString(),
    newRefreshToken,
    rotatedSession.tokenFamily,
    meta
  );

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    user: user.omitPassword(),
  };
};

export const logoutUserService = async ({
  accessToken,
  refreshToken,
  userId,
}: {
  accessToken?: string;
  refreshToken?: string;
  userId?: string;
}) => {
  const now = new Date();
  let resolvedUserId = userId;

  if (accessToken) {
    if (!resolvedUserId) {
      try {
        const decoded = verifyAccessToken(accessToken);
        resolvedUserId = decoded.userId;
      } catch {
        // Expired or invalid token still gets blacklisted
      }
    }

    try {
      await redis.set(
        REDIS_KEYS.TOKEN_BLACKLIST(accessToken),
        "1",
        "EX",
        REDIS_TTL.SESSION
      );
    } catch (err) {
      logger.warn("redis_token_blacklist_failed", { error: err });
    }
  }

  if (refreshToken) {
    const tokenHash = hashRefreshToken(refreshToken);
    const revoked = await RefreshSessionModel.findOneAndUpdate(
      { tokenHash, revokedAt: null },
      { $set: { revokedAt: now } },
      { new: true }
    );
    if (revoked) {
      resolvedUserId = revoked.userId.toString();
    } else if (!resolvedUserId) {
      try {
        const decoded = verifyRefreshToken(refreshToken);
        resolvedUserId = decoded.userId;
      } catch {
        // Token may already be expired during logout
      }
    }
  } else if (resolvedUserId) {
    await RefreshSessionModel.updateMany(
      { userId: resolvedUserId, revokedAt: null },
      { $set: { revokedAt: now } }
    );
  }

  if (resolvedUserId) {
    await deleteCache(
      REDIS_KEYS.USER_SESSION(resolvedUserId),
      REDIS_KEYS.USER_PROFILE(resolvedUserId)
    );
  }
};
