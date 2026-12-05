import {
  escapeHtml,
  mailService,
  sanitizeEmailUrl,
} from "../modules/mail";

export { escapeHtml, sanitizeEmailUrl };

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

/**
 * Backward-compatible facade over `mailService.sendMailNow`.
 * Prefer `mailService.queueMail` / `mailService.queueBulkMail` for new callers.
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

  return await mailService.sendMailNow({
    to: mailOptions.to,
    subject: mailOptions.subject,
    text: mailOptions.text,
    html: mailOptions.html,
    metadata: { category: "legacy-direct" },
  });
};

/**
 * Backward-compatible facade over `mailService.sendMailNow` using the
 * `WORKSPACE_INVITATION` template.
 */
export const sendInvitationEmail = async ({
  to,
  inviterName,
  workspaceName,
  role,
  inviteUrl,
  expiresInDays = 7,
}: SendInvitationEmailParams) => {
  return await mailService.sendMailNow({
    to,
    template: {
      name: "WORKSPACE_INVITATION",
      data: {
        inviterName,
        workspaceName,
        role,
        inviteUrl,
        expiresInDays,
      },
    },
    priority: "high",
    metadata: { category: "workspace-invitation" },
  });
};
