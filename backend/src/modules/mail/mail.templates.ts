import { MailTemplatePayload } from "./mail.types";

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

export interface RenderedMailTemplate {
  subject: string;
  text: string;
  html: string;
}

export function renderMailTemplate(
  template: MailTemplatePayload
): RenderedMailTemplate {
  switch (template.name) {
    case "WORKSPACE_INVITATION": {
      const {
        inviterName,
        workspaceName,
        role,
        inviteUrl,
        expiresInDays = 7,
      } = template.data;

      const safeInviter = escapeHtml(inviterName);
      const safeWorkspace = escapeHtml(workspaceName);
      const safeRole = escapeHtml(role);
      const safeUrl = sanitizeEmailUrl(inviteUrl);
      const safeHref = escapeHtml(safeUrl);

      const subject = `${inviterName} invited you to join ${workspaceName} on TaskNova`;
      const text = `${inviterName} invited you to join ${workspaceName} on TaskNova as ${role}. Accept your invitation here: ${safeUrl}`;
      const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>TaskNova Workspace Invitation</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:560px;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.06);">
          <tr>
            <td style="background-color:#18181b;padding:24px 32px;text-align:left;">
              <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:600;letter-spacing:-0.02em;">TaskNova</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h2 style="margin:0 0 12px;color:#18181b;font-size:22px;font-weight:600;">
                You're invited to join ${safeWorkspace}
              </h2>
              <p style="margin:0 0 20px;color:#52525b;font-size:15px;line-height:1.6;">
                <strong style="color:#18181b;">${safeInviter}</strong> has invited you to collaborate in the
                <strong style="color:#18181b;">${safeWorkspace}</strong> workspace on TaskNova as a
                <strong style="color:#18181b;">${safeRole}</strong>.
              </p>
              <table cellpadding="0" cellspacing="0" style="margin:28px 0;">
                <tr>
                  <td style="background-color:#18181b;border-radius:8px;">
                    <a href="${safeHref}" style="display:inline-block;padding:13px 28px;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;">
                      Accept Invitation
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 12px;color:#71717a;font-size:13px;line-height:1.5;">
                Or copy and paste this link into your browser:
              </p>
              <p style="margin:0 0 24px;color:#3f3f46;font-size:12px;word-break:break-all;background:#f4f4f5;padding:10px 12px;border-radius:6px;">
                ${safeHref}
              </p>
              <p style="margin:0;color:#a1a1aa;font-size:12px;">
                This invitation will expire in ${expiresInDays} day${expiresInDays === 1 ? "" : "s"}.
                If you did not expect this invitation, you can safely ignore this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

      return { subject, text, html };
    }

    case "NOTIFICATION": {
      const { title, message, actionUrl, actionLabel } = template.data;
      const safeTitle = escapeHtml(title);
      const safeMessage = escapeHtml(message);
      const safeActionUrl = actionUrl ? sanitizeEmailUrl(actionUrl) : null;
      const safeActionLabel = escapeHtml(actionLabel || "View in TaskNova");

      const subject = `[TaskNova] ${title}`;
      const text = safeActionUrl ? `${message}\n\n${safeActionUrl}` : message;
      const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;line-height:1.6;color:#18181b;max-width:560px;margin:0 auto;">
  <h2 style="color:#4f46e5;margin:0 0 12px;">${safeTitle}</h2>
  <p style="margin:0 0 20px;color:#3f3f46;">${safeMessage}</p>
  ${
    safeActionUrl && safeActionUrl !== "#"
      ? `<p style="margin:0 0 20px;"><a href="${escapeHtml(safeActionUrl)}" style="display:inline-block;padding:10px 20px;background:#4f46e5;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;">${safeActionLabel}</a></p>`
      : ""
  }
  <hr style="border:0;border-top:1px solid #e4e4e7;margin:20px 0;" />
  <p style="font-size:12px;color:#71717a;margin:0;">
    You received this notification from your TaskNova workspace.
  </p>
</div>`.trim();

      return { subject, text, html };
    }

    case "GENERIC": {
      const { title, greeting, body, actionUrl, actionLabel, footerNote } =
        template.data;
      const safeTitle = escapeHtml(title);
      const safeGreeting = greeting ? escapeHtml(greeting) : "";
      const safeBody = escapeHtml(body).replace(/\n/g, "<br />");
      const safeActionUrl = actionUrl ? sanitizeEmailUrl(actionUrl) : null;
      const safeActionLabel = escapeHtml(actionLabel || "Open TaskNova");
      const safeFooter = escapeHtml(
        footerNote || "Sent by TaskNova."
      );

      const textParts = [greeting, body, safeActionUrl].filter(Boolean);
      const text = textParts.join("\n\n");
      const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;line-height:1.6;color:#18181b;max-width:560px;margin:0 auto;">
  <h2 style="margin:0 0 12px;color:#18181b;">${safeTitle}</h2>
  ${safeGreeting ? `<p style="margin:0 0 12px;color:#3f3f46;">${safeGreeting}</p>` : ""}
  <p style="margin:0 0 20px;color:#3f3f46;">${safeBody}</p>
  ${
    safeActionUrl && safeActionUrl !== "#"
      ? `<p style="margin:0 0 20px;"><a href="${escapeHtml(safeActionUrl)}" style="display:inline-block;padding:10px 20px;background:#18181b;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;">${safeActionLabel}</a></p>`
      : ""
  }
  <hr style="border:0;border-top:1px solid #e4e4e7;margin:20px 0;" />
  <p style="font-size:12px;color:#71717a;margin:0;">${safeFooter}</p>
</div>`.trim();

      return { subject: title, text, html };
    }
  }
}
