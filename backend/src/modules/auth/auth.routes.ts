import { Router } from "express";
import {
  loginController,
  logOutController,
  refreshTokenController,
  registerUserController,
} from "./auth.controller";
import { createRateLimiter } from "../../common/middlewares/security.middleware";

const authRoutes = Router();

const authLimiter = createRateLimiter({
  keyPrefix: "auth",
  windowSeconds: Number(process.env.AUTH_RATE_LIMIT_WINDOW_SEC ?? 900),
  maxRequests: Number(
    process.env.AUTH_RATE_LIMIT_MAX ??
      (process.env.NODE_ENV === "production" ? 20 : 120)
  ),
  message: "Too many authentication attempts. Please try again shortly.",
});

const refreshLimiter = createRateLimiter({
  keyPrefix: "auth-refresh",
  windowSeconds: 60,
  maxRequests: Number(
    process.env.REFRESH_RATE_LIMIT_MAX ??
      (process.env.NODE_ENV === "production" ? 30 : 120)
  ),
  message: "Too many token refresh attempts. Please try again shortly.",
});

authRoutes.post("/register", authLimiter, registerUserController);
authRoutes.post("/login", authLimiter, loginController);
authRoutes.post("/refresh", refreshLimiter, refreshTokenController);
authRoutes.post("/logout", logOutController);

export default authRoutes;
