import mongoose, { Document, Schema } from "mongoose";

export enum OutboxStatus {
  PENDING = "PENDING",
  PROCESSING = "PROCESSING",
  PUBLISHED = "PUBLISHED",
  FAILED = "FAILED",
}

export enum OutboxEventType {
  COMMENT_CREATED = "COMMENT_CREATED",
  COMMENT_UPDATED = "COMMENT_UPDATED",
  COMMENT_DELETED = "COMMENT_DELETED",
  COMMENT_REACTION = "COMMENT_REACTION",
}

export interface OutboxEventDocument extends Document {
  eventId: string;
  eventType: OutboxEventType;
  aggregateId: string;
  aggregateType: string;
  workspaceId: string;
  payload: Record<string, any>;
  status: OutboxStatus;
  retryCount: number;
  lastError: string | null;
  scheduledFor: Date;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const outboxEventSchema = new Schema<OutboxEventDocument>(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    eventType: {
      type: String,
      enum: Object.values(OutboxEventType),
      required: true,
      index: true,
    },
    aggregateId: {
      type: String,
      required: true,
      index: true,
    },
    aggregateType: {
      type: String,
      required: true,
      default: "Comment",
    },
    workspaceId: {
      type: String,
      required: true,
      index: true,
    },
    payload: {
      type: Schema.Types.Mixed,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(OutboxStatus),
      default: OutboxStatus.PENDING,
      index: true,
    },
    retryCount: {
      type: Number,
      default: 0,
    },
    lastError: {
      type: String,
      default: null,
    },
    scheduledFor: {
      type: Date,
      default: Date.now,
      index: true,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// High-speed compound index for finding pending events to dispatch
outboxEventSchema.index({ status: 1, scheduledFor: 1, retryCount: 1 });
outboxEventSchema.index({ createdAt: -1 });

const OutboxEventModel = mongoose.model<OutboxEventDocument>(
  "OutboxEvent",
  outboxEventSchema
);

export default OutboxEventModel;
