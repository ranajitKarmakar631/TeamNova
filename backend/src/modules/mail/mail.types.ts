export type MailPriority = "high" | "normal" | "low";

export type MailTemplateName =
  | "WORKSPACE_INVITATION"
  | "NOTIFICATION"
  | "GENERIC";

export interface WorkspaceInvitationTemplateData {
  inviterName: string;
  workspaceName: string;
  role: string;
  inviteUrl: string;
  expiresInDays?: number;
}

export interface NotificationTemplateData {
  title: string;
  message: string;
  actionUrl?: string;
  actionLabel?: string;
}

export interface GenericTemplateData {
  title: string;
  greeting?: string;
  body: string;
  actionUrl?: string;
  actionLabel?: string;
  footerNote?: string;
}

export type MailTemplatePayload =
  | {
      name: "WORKSPACE_INVITATION";
      data: WorkspaceInvitationTemplateData;
    }
  | {
      name: "NOTIFICATION";
      data: NotificationTemplateData;
    }
  | {
      name: "GENERIC";
      data: GenericTemplateData;
    };

export interface MailAttachment {
  filename: string;
  content?: string | Buffer;
  path?: string;
  contentType?: string;
}

export interface MailMetadata {
  category?: string;
  workspaceId?: string;
  userId?: string;
  entityId?: string;
  [key: string]: unknown;
}

export interface MailMessageInput {
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  replyTo?: string;
  from?: string;
  subject?: string;
  text?: string;
  html?: string;
  template?: MailTemplatePayload;
  attachments?: MailAttachment[];
  headers?: Record<string, string>;
  priority?: MailPriority;
  /**
   * Deterministic key used to prevent duplicate email sends across retries
   * and concurrent requests.
   */
  idempotencyKey?: string;
  /**
   * TTL in seconds for remembering a completed send for `idempotencyKey`.
   * Defaults to 7 days.
   */
  idempotencyTtlSeconds?: number;
  metadata?: MailMetadata;
}

export interface NormalizedMailPayload {
  to: string[];
  cc?: string[];
  bcc?: string[];
  replyTo?: string;
  from?: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: MailAttachment[];
  headers?: Record<string, string>;
  priority: MailPriority;
  idempotencyKey?: string;
  idempotencyTtlSeconds: number;
  metadata?: MailMetadata;
  outboxId?: string;
}

export interface QueueMailOptions {
  delayMs?: number;
  /**
   * When true (default), if Redis/BullMQ is unavailable when queueing,
   * falls back to direct SMTP dispatch so critical emails are not lost.
   */
  fallbackToDirect?: boolean;
}

export interface SendMailResult {
  status: "QUEUED" | "SENT" | "DEDUPLICATED" | "RETRYING" | "DEAD_LETTER" | "FAILED";
  queued: boolean;
  deduplicated?: boolean;
  jobId?: string;
  outboxId?: string;
  messageId?: string;
  previewUrl?: string | false;
  error?: string;
}
