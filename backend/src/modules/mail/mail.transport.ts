import nodemailer, { Transporter } from "nodemailer";
import { config } from "../../config/app.config";
import { logger } from "../../common/utils/logger";
import { NormalizedMailPayload } from "./mail.types";

let cachedTransporter: Transporter | null = null;

/**
 * Strips CR/LF characters to prevent SMTP header injection.
 */
export function sanitizeHeaderValue(value: string): string {
  return String(value).replace(/[\r\n]+/g, " ").trim();
}

const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmailAddress(email: string): boolean {
  const cleaned = sanitizeHeaderValue(email);
  return cleaned.length > 3 && cleaned.length <= 320 && BASIC_EMAIL_REGEX.test(cleaned);
}

/**
 * Classifies whether an SMTP/mail error is permanent (should NOT be retried)
 * vs transient (safe to retry with backoff).
 */
export function isPermanentMailError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as {
    responseCode?: number;
    code?: string;
    message?: string;
  };

  // SMTP 5xx permanent negative completion replies (except 554/rate-limit edge cases handled carefully,
  // 500-504 syntax/command errors, 550-553 mailbox unavailable/rejected)
  if (typeof anyErr.responseCode === "number") {
    if (anyErr.responseCode >= 500 && anyErr.responseCode < 600) {
      return true;
    }
  }

  // Configuration / auth / validation errors that will never succeed on retry
  if (
    anyErr.code === "EAUTH" ||
    anyErr.code === "EENVELOPE" ||
    anyErr.code === "EMESSAGE"
  ) {
    return true;
  }

  if (
    typeof anyErr.message === "string" &&
    anyErr.message.includes("SMTP configuration")
  ) {
    return true;
  }

  return false;
}

export function resetMailTransporter(): void {
  if (cachedTransporter) {
    try {
      cachedTransporter.close();
    } catch {
      // Ignore close errors
    }
    cachedTransporter = null;
  }
}

export async function getMailTransporter(): Promise<Transporter> {
  if (cachedTransporter) {
    return cachedTransporter;
  }

  const smtpHost = config.SMTP_HOST || process.env.EMAIL_HOST;
  const smtpUser = config.SMTP_USER || process.env.EMAIL_USER;
  const smtpPass = config.SMTP_PASS || process.env.EMAIL_PASS;

  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(config.SMTP_PORT || process.env.EMAIL_PORT || 587);
    const secure = config.SMTP_SECURE === "true" || port === 465;

    cachedTransporter = nodemailer.createTransport({
      pool: true,
      maxConnections: Number(process.env.SMTP_MAX_CONNECTIONS || 5),
      maxMessages: Number(process.env.SMTP_MAX_MESSAGES || 100),
      connectionTimeout: Number(process.env.SMTP_CONNECTION_TIMEOUT_MS || 10_000),
      greetingTimeout: Number(process.env.SMTP_GREETING_TIMEOUT_MS || 10_000),
      socketTimeout: Number(process.env.SMTP_SOCKET_TIMEOUT_MS || 20_000),
      host: smtpHost,
      port,
      secure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    return cachedTransporter;
  }

  if (config.NODE_ENV === "production") {
    throw new Error(
      "SMTP configuration (SMTP_HOST, SMTP_USER, SMTP_PASS) is required in production"
    );
  }

  // Development/test Ethereal fallback
  const testAccount = await nodemailer.createTestAccount();
  cachedTransporter = nodemailer.createTransport({
    host: "smtp.ethereal.email",
    port: 587,
    secure: false,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });
  return cachedTransporter;
}

export async function dispatchViaSmtp(
  payload: NormalizedMailPayload
): Promise<{ messageId: string; previewUrl?: string | false }> {
  const transporter = await getMailTransporter();
  const defaultFrom =
    config.SMTP_FROM || process.env.EMAIL_USER || "no-reply@tasknova.com";
  const from = payload.from
    ? sanitizeHeaderValue(payload.from)
    : `"TaskNova" <${sanitizeHeaderValue(defaultFrom)}>`;

  const sanitizedHeaders = payload.headers
    ? Object.fromEntries(
        Object.entries(payload.headers).map(([k, v]) => [
          sanitizeHeaderValue(k),
          sanitizeHeaderValue(v),
        ])
      )
    : undefined;

  try {
    const info = await transporter.sendMail({
      from,
      to: payload.to,
      cc: payload.cc,
      bcc: payload.bcc,
      replyTo: payload.replyTo ? sanitizeHeaderValue(payload.replyTo) : undefined,
      subject: sanitizeHeaderValue(payload.subject),
      text: payload.text,
      html: payload.html,
      attachments: payload.attachments,
      headers: sanitizedHeaders,
      priority: payload.priority,
    });

    const previewUrl =
      config.NODE_ENV !== "production"
        ? nodemailer.getTestMessageUrl(info)
        : false;

    logger.info("mail_dispatched", {
      messageId: info.messageId,
      recipientCount: payload.to.length,
      category: payload.metadata?.category,
      idempotencyKey: payload.idempotencyKey,
      ...(previewUrl ? { previewUrl } : {}),
    });

    return {
      messageId: info.messageId,
      previewUrl,
    };
  } catch (err) {
    // Reset pooled transporter on connection-level errors so the next attempt reconnects cleanly
    const code = (err as { code?: string })?.code;
    if (
      code === "ECONNECTION" ||
      code === "ECONNRESET" ||
      code === "ETIMEDOUT" ||
      code === "EPIPE"
    ) {
      resetMailTransporter();
    }
    throw err;
  }
}
