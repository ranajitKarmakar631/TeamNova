import crypto from "crypto";
import { z } from "zod";
import { getOptionalEnv } from "../common/utils/get-env";

const ephemeralDevSecrets = {
  session: crypto.randomBytes(32).toString("hex"),
  jwtAccess: crypto.randomBytes(32).toString("hex"),
  jwtRefresh: crypto.randomBytes(32).toString("hex"),
};

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.string().regex(/^\d+$/, "PORT must be numeric").default("5000"),
  BASE_PATH: z.string().min(1).default("/api"),
  MONGO_URI: z.string(),
  SESSION_SECRET: z.string(),
  SESSION_EXPIRES_IN: z.string().min(1).default("1d"),
  JWT_ACCESS_SECRET: z.string(),
  JWT_ACCESS_EXPIRES_IN: z.string().min(1).default("15m"),
  JWT_REFRESH_SECRET: z.string(),
  JWT_REFRESH_EXPIRES_IN: z.string().min(1).default("7d"),
  FRONTEND_ORIGIN: z.string().min(1).default("http://localhost:5173"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  SMTP_SECURE: z.string().optional(),
});

export type AppConfig = z.infer<typeof envSchema>;

/**
 * Validates and constructs runtime application configuration from environment
 * variables. In production, missing or weak cryptographic secrets fail fast.
 */
export function buildAppConfig(
  env: NodeJS.ProcessEnv = process.env
): AppConfig {
  const nodeEnv = (env.NODE_ENV || "development") as
    | "development"
    | "test"
    | "production";
  const isProd = nodeEnv === "production";

  const raw = {
    NODE_ENV: nodeEnv,
    PORT: env.PORT || "5000",
    BASE_PATH: env.BASE_PATH || "/api",
    MONGO_URI: env.MONGO_URI || "",
    SESSION_SECRET:
      env.SESSION_SECRET || (isProd ? "" : ephemeralDevSecrets.session),
    SESSION_EXPIRES_IN: env.SESSION_EXPIRES_IN || "1d",
    JWT_ACCESS_SECRET:
      env.JWT_ACCESS_SECRET || (isProd ? "" : ephemeralDevSecrets.jwtAccess),
    JWT_ACCESS_EXPIRES_IN: env.JWT_ACCESS_EXPIRES_IN || "15m",
    JWT_REFRESH_SECRET:
      env.JWT_REFRESH_SECRET || (isProd ? "" : ephemeralDevSecrets.jwtRefresh),
    JWT_REFRESH_EXPIRES_IN: env.JWT_REFRESH_EXPIRES_IN || "7d",
    FRONTEND_ORIGIN: env.FRONTEND_ORIGIN || "http://localhost:3000",
    SMTP_HOST: env.SMTP_HOST || getOptionalEnv("SMTP_HOST"),
    SMTP_PORT: env.SMTP_PORT || getOptionalEnv("SMTP_PORT"),
    SMTP_USER: env.SMTP_USER || getOptionalEnv("SMTP_USER"),
    SMTP_PASS: env.SMTP_PASS || getOptionalEnv("SMTP_PASS"),
    SMTP_FROM: env.SMTP_FROM || getOptionalEnv("SMTP_FROM"),
    SMTP_SECURE: env.SMTP_SECURE || getOptionalEnv("SMTP_SECURE"),
  };

  const parsed = envSchema.parse(raw);

  if (isProd) {
    const errors: string[] = [];
    if (!parsed.MONGO_URI) errors.push("MONGO_URI is required in production");
    if (parsed.SESSION_SECRET.length < 32) {
      errors.push("SESSION_SECRET must be at least 32 characters in production");
    }
    if (parsed.JWT_ACCESS_SECRET.length < 32) {
      errors.push(
        "JWT_ACCESS_SECRET must be at least 32 characters in production"
      );
    }
    if (parsed.JWT_REFRESH_SECRET.length < 32) {
      errors.push(
        "JWT_REFRESH_SECRET must be at least 32 characters in production"
      );
    }
    if (errors.length > 0) {
      throw new Error(`Invalid production configuration: ${errors.join("; ")}`);
    }
  }

  return parsed;
}

export const config = buildAppConfig();
