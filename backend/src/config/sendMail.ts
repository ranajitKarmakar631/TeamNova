import nodemailer, { Transporter } from "nodemailer";
import { config } from "./app.config";
import { logger } from "../common/utils/logger";

export interface SendEmailOptions {
  to: string;
  subject: string;
  text?: string;
  html?: string;
}

export interface SendInvitationEmailParams {
  to: string;
  inviterName: string;
  workspaceName: string;
  role: string;
  inviteUrl: string;
  expiresInDays?: number;
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Escapes untrusted strings before embedding them in HTML email templates.
 */
export function escapeHtml(value: string): string {
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

/**
 * Allows only http/https links in email CTAs; falls back to "#" otherwise.
 */
export function sanitizeEmailUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Fall through
  }
  return "#";
}

let cachedTransporter: Transporter | null = null;

async function getTransporter(): Promise<Transporter> {
  if (cachedTransporter) {
    return cachedTransporter;
  }

  const smtpHost = config.SMTP_HOST || process.env.EMAIL_HOST;
  const smtpUser = config.SMTP_USER || process.env.EMAIL_USER;
  const smtpPass = config.SMTP_PASS || process.env.EMAIL_PASS;

  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(config.SMTP_PORT || process.env.EMAIL_PORT || 587);
    const secure =
      config.SMTP_SECURE === "true" || port === 465;

    cachedTransporter = nodemailer.createTransport({
      pool: true,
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
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });
  return cachedTransporter;
}

/**
 * Sends a transactional email using the configured SMTP transport (or Ethereal in non-production).
 */
export const sendEmail = async (options: string | SendEmailOptions) => {
  const mailOptions: SendEmailOptions =
    typeof options === "string"
      ? {
          to: options,
          subject: "Hello from TaskNova",
          text: "Greetings from the TaskNova team.",
          html: `
            <h1>Greetings from TaskNova</h1>
            <p>You received this message from TaskNova notification service.</p>
          `,
        }
      : options;

  const transporter = await getTransporter();
  const fromAddress =
    config.SMTP_FROM || process.env.EMAIL_USER || "no-reply@tasknova.com";

  const info = await transporter.sendMail({
    from: `"TaskNova" <${fromAddress}>`,
    to: mailOptions.to,
    subject: mailOptions.subject,
    text: mailOptions.text || mailOptions.subject,
    html: mailOptions.html,
  });

  logger.info("email_dispatched", {
    messageId: info.messageId,
    ...(config.NODE_ENV !== "production" && nodemailer.getTestMessageUrl(info)
      ? { previewUrl: nodemailer.getTestMessageUrl(info) }
      : {}),
  });

  return info;
};

/**
 * Sends a workspace invitation email with all interpolated fields HTML-escaped.
 */
export const sendInvitationEmail = async ({
  to,
  inviterName,
  workspaceName,
  role,
  inviteUrl,
  expiresInDays = 7,
}: SendInvitationEmailParams) => {
  const safeInviter = escapeHtml(inviterName);
  const safeWorkspace = escapeHtml(workspaceName);
  const safeRole = escapeHtml(role);
  const safeUrl = escapeHtml(sanitizeEmailUrl(inviteUrl));

  const subject = `${inviterName} invited you to join ${workspaceName} on TaskNova`;
  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Workspace Invitation</title>
      <style>
        body {
          margin: 0;
          padding: 0;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          background-color: #f4f5f7;
          color: #333333;
        }
        .container {
          max-width: 580px;
          margin: 32px auto;
          background-color: #ffffff;
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.07);
          border: 1px solid #e5e7eb;
        }
        .header {
          background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
          padding: 32px 36px;
          text-align: center;
        }
        .header h1 {
          color: #ffffff;
          font-size: 26px;
          margin: 0;
          font-weight: 700;
          letter-spacing: -0.5px;
        }
        .header p {
          color: rgba(255, 255, 255, 0.85);
          font-size: 14px;
          margin: 6px 0 0 0;
        }
        .body {
          padding: 36px;
        }
        .greeting {
          font-size: 18px;
          font-weight: 600;
          color: #111827;
          margin-bottom: 16px;
        }
        .description {
          font-size: 15px;
          line-height: 1.6;
          color: #4b5563;
          margin-bottom: 24px;
        }
        .invite-box {
          background-color: #f9fafb;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          padding: 18px 20px;
          margin-bottom: 28px;
        }
        .invite-row {
          display: flex;
          justify-content: space-between;
          padding: 6px 0;
          font-size: 14px;
        }
        .label {
          color: #6b7280;
        }
        .value {
          font-weight: 600;
          color: #111827;
        }
        .badge {
          display: inline-block;
          background-color: #ede9fe;
          color: #6d28d9;
          font-weight: 700;
          font-size: 12px;
          padding: 2px 8px;
          border-radius: 9999px;
          text-transform: uppercase;
        }
        .cta-container {
          text-align: center;
          margin: 32px 0 24px 0;
        }
        .cta-btn {
          display: inline-block;
          background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
          color: #ffffff !important;
          text-decoration: none;
          font-size: 16px;
          font-weight: 600;
          padding: 14px 36px;
          border-radius: 8px;
          box-shadow: 0 4px 14px rgba(79, 70, 229, 0.35);
        }
        .fallback {
          font-size: 13px;
          color: #6b7280;
          line-height: 1.5;
          margin-top: 24px;
          word-break: break-all;
          border-top: 1px solid #f3f4f6;
          padding-top: 16px;
        }
        .fallback a {
          color: #4f46e5;
        }
        .footer {
          background-color: #fafafa;
          border-top: 1px solid #f3f4f6;
          padding: 20px 36px;
          text-align: center;
          font-size: 12px;
          color: #9ca3af;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>TaskNova</h1>
          <p>Collaborative Workspace Platform</p>
        </div>
        <div class="body">
          <div class="greeting">You have been invited!</div>
          <p class="description">
            <strong>${safeInviter}</strong> invited you to collaborate in <strong>${safeWorkspace}</strong> on TaskNova.
          </p>
          <div class="invite-box">
            <div class="invite-row">
              <span class="label">Workspace: </span>
              <span class="value">${safeWorkspace}</span>
            </div>
            <div class="invite-row">
              <span class="label">Role: </span>
              <span class="badge">${safeRole}</span>
            </div>
            <div class="invite-row">
              <span class="label">Expires in: </span>
              <span class="value">${Number(expiresInDays) || 7} day(s)</span>
            </div>
          </div>
          <div class="cta-container">
            <a class="cta-btn" href="${safeUrl}">Accept Invitation</a>
          </div>
          <div class="fallback">
            If the button does not work, copy and paste this URL into your browser:<br />
            <a href="${safeUrl}">${safeUrl}</a>
          </div>
        </div>
        <div class="footer">
          If you were not expecting this invitation, you can safely ignore this email.
        </div>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to,
    subject,
    text: `${inviterName} invited you to join ${workspaceName} on TaskNova as ${role}. Accept your invitation here: ${sanitizeEmailUrl(inviteUrl)}`,
    html,
  });
};
