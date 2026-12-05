import { Request, Response } from "express";
import { UnauthorizedException } from "../../common/utils/appError";
import { asyncHandler } from "../../common/middlewares/asyncHandler.middleware";
import { HTTPSTATUS } from "../../config/http.config";
import { loginSchema, registerSchema } from "./auth.validation";
import {
  loginUserService,
  logoutUserService,
  refreshTokenService,
  registerUserService,
} from "./auth.service";
import {
  clearAuthCookies,
  setAuthCookies,
} from "../../common/utils/jwt";

export const registerUserController = asyncHandler(
  async (req: Request, res: Response) => {
    const body = registerSchema.parse({
      ...req.body,
    });

    const result = await registerUserService(body, {
      userAgent: req.get("user-agent") ?? null,
      ipAddress: req.ip ?? null,
    });

    setAuthCookies(res, result.accessToken, result.refreshToken);

    return res.status(HTTPSTATUS.CREATED).json({
      message: "User registered successfully",
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
  }
);

export const loginController = asyncHandler(
  async (req: Request, res: Response) => {
    const body = loginSchema.parse(req.body);

    const result = await loginUserService(body, {
      userAgent: req.get("user-agent") ?? null,
      ipAddress: req.ip ?? null,
    });

    setAuthCookies(res, result.accessToken, result.refreshToken);

    return res.status(HTTPSTATUS.OK).json({
      message: "Logged in successfully",
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
  }
);

export const refreshTokenController = asyncHandler(
  async (req: Request, res: Response) => {
    const rawRefreshToken =
      req.cookies?.refreshToken ??
      req.body?.refreshToken ??
      req.headers["x-refresh-token"];

    if (typeof rawRefreshToken !== "string" || !rawRefreshToken.trim()) {
      throw new UnauthorizedException("Invalid or missing refresh token.");
    }

    const result = await refreshTokenService(rawRefreshToken, {
      userAgent: req.get("user-agent") ?? null,
      ipAddress: req.ip ?? null,
    });

    setAuthCookies(res, result.accessToken, result.refreshToken);

    return res.status(HTTPSTATUS.OK).json({
      message: "Access token refreshed successfully",
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      user: result.user,
    });
  }
);

export const logOutController = asyncHandler(
  async (req: Request, res: Response) => {
    const accessToken =
      req.cookies?.accessToken ||
      (req.headers.authorization?.startsWith("Bearer ")
        ? req.headers.authorization.split(" ")[1]
        : undefined);

    const refreshToken =
      req.cookies?.refreshToken ||
      req.body?.refreshToken ||
      (req.headers["x-refresh-token"] as string);

    await logoutUserService({
      accessToken,
      refreshToken,
      userId: req.user?._id?.toString(),
    });

    clearAuthCookies(res);

    return res
      .status(HTTPSTATUS.OK)
      .json({ message: "Logged out successfully" });
  }
);
