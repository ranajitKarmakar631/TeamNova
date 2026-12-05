import mongoose, { Document, Schema } from "mongoose";
import { NormalizedMailPayload } from "./mail.types";

export enum MailOutboxStatus {
  PENDING = "PENDING",
  QUEUED = "QUEUED",
  SENT = "SENT",
  RETRYING = "RETRYING",
  DEAD_LETTER = "DEAD_LETTER",
}

export interface MailOutboxDocument extends Document {
  _id: mongoose.Types.ObjectId;
  idempotencyKey?: string | null;
  status: MailOutboxStatus;
  payload: NormalizedMailPayload;
  jobId?: string | null;
  messageId?: string | null;
  attempts: number;
  maxRecoveryAttempts: number;
  nextRetryAt: Date;
  lastError?: string | null;
  isPermanentFailure: boolean;
  lockedAt?: Date | null;
  sentAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const mailOutboxSchema = new Schema<MailOutboxDocument>(
  {
    idempotencyKey: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(MailOutboxStatus),
      default: MailOutboxStatus.PENDING,
      required: true,
    },
    payload: {
      type: Schema.Types.Mixed,
      required: true,
    },
    jobId: {
      type: String,
      default: null,
    },
    messageId: {
      type: String,
      default: null,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxRecoveryAttempts: {
      type: Number,
      default: 5,
      min: 1,
    },
    nextRetryAt: {
      type: Date,
      default: Date.now,
    },
    lastError: {
      type: String,
      default: null,
    },
    isPermanentFailure: {
      type: Boolean,
      default: false,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate outbox records for the same non-null idempotencyKey
mailOutboxSchema.index(
  { idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  }
);

// Sweeper lookup indexes
mailOutboxSchema.index({ status: 1, nextRetryAt: 1 });
mailOutboxSchema.index({ status: 1, updatedAt: 1 });

// Auto-prune successfully sent mail logs after 30 days
mailOutboxSchema.index(
  { sentAt: 1 },
  {
    expireAfterSeconds: 30 * 24 * 60 * 60,
    partialFilterExpression: { sentAt: { $type: "date" } },
  }
);

const MailOutboxModel = mongoose.model<MailOutboxDocument>(
  "MailOutbox",
  mailOutboxSchema
);

export default MailOutboxModel;
