import { Socket } from "socket.io";
import { UnauthorizedException } from "../../../common/utils/appError";
import { verifyAccessToken } from "../../../common/utils/jwt";
import { UserModel } from "../../user";
import { redis } from "../../../redis/redis.service";
import { REDIS_KEYS } from "../../../redis/redis.keys";

export const socketAuthMiddleware = async (
  socket: Socket,
  next: (err?: Error) => void
) => {
  try {
    let token = socket.handshake.auth?.token;

    if (!token && socket.handshake.headers?.cookie) {
      const rawCookies = socket.handshake.headers.cookie.split(";");
      for (const cookie of rawCookies) {
        const eqIndex = cookie.indexOf("=");
        if (eqIndex === -1) continue;
        const name = cookie.slice(0, eqIndex).trim();
        const val = cookie.slice(eqIndex + 1).trim();
        if (name === "accessToken" && val) {
          token = decodeURIComponent(val);
          break;
        }
      }
    }

    if (!token) {
      throw new UnauthorizedException("Unauthorized. Please log in.");
    }

    // Reject tokens revoked via logout
    try {
      const isBlacklisted = await redis.get(REDIS_KEYS.TOKEN_BLACKLIST(token));
      if (isBlacklisted) {
        throw new UnauthorizedException("Session revoked. Please log in again.");
      }
    } catch (err) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      // Continue only if Redis lookup itself errors transiently
    }

    const decoded = verifyAccessToken(token);

    const user = await UserModel.findById(decoded.userId)
      .select("-password")
      .lean();
    if (!user || user.isActive === false) {
      throw new UnauthorizedException("User not found or account deactivated.");
    }

    socket.data.userId = user._id.toString();
    next();
  } catch {
    next(new Error("Invalid or expired token"));
  }
};
