import { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { HTTPSTATUS } from "../../config/http.config";
import { AppError } from "../utils/appError";
import { ErrorCodeEnum } from "../enums/error-code.enum";
import { logger } from "../utils/logger";
import { config } from "../../config/app.config";
import { AuthenticatedRequest } from "./security.middleware";

/**
 * Global Express error handler mapping known validation, database, JWT, and domain
 * errors into structured HTTP responses without leaking internals in production.
 */
export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const requestId = (req as AuthenticatedRequest).requestId;

  logger.error("request_error", {
    requestId,
    method: req.method,
    path: req.path,
    error,
  });

  if (error instanceof SyntaxError && "body" in error) {
    res.status(HTTPSTATUS.BAD_REQUEST).json({
      message: "Invalid JSON payload, please check your request body",
      errorCode: ErrorCodeEnum.VALIDATION_ERROR,
      requestId,
    });
    return;
  }

  if (error instanceof ZodError) {
    const errors = error.issues.map((err) => ({
      field: err.path.join("."),
      message: err.message,
    }));
    res.status(HTTPSTATUS.BAD_REQUEST).json({
      message: "Validation failed",
      errorCode: ErrorCodeEnum.VALIDATION_ERROR,
      errors,
      requestId,
    });
    return;
  }

  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      message: error.message,
      errorCode: error.errorCode,
      requestId,
    });
    return;
  }

  if (error?.name === "CastError") {
    res.status(HTTPSTATUS.BAD_REQUEST).json({
      message: `Invalid identifier format${error?.path ? ` for ${error.path}` : ""}`,
      errorCode: ErrorCodeEnum.VALIDATION_ERROR,
      requestId,
    });
    return;
  }

  if (error?.code === 11000) {
    res.status(HTTPSTATUS.CONFLICT).json({
      message: "A record with this unique value already exists",
      errorCode: ErrorCodeEnum.VALIDATION_ERROR,
      requestId,
    });
    return;
  }

  if (
    error?.name === "JsonWebTokenError" ||
    error?.name === "TokenExpiredError"
  ) {
    res.status(HTTPSTATUS.UNAUTHORIZED).json({
      message: "Invalid or expired authentication token",
      errorCode: ErrorCodeEnum.ACCESS_UNAUTHORIZED,
      requestId,
    });
    return;
  }

  res.status(HTTPSTATUS.INTERNAL_SERVER_ERROR).json({
    message: "Internal Server Error",
    errorCode: ErrorCodeEnum.INTERNAL_SERVER_ERROR,
    requestId,
    ...(config.NODE_ENV !== "production" && error?.message
      ? { error: error.message }
      : {}),
  });
};
