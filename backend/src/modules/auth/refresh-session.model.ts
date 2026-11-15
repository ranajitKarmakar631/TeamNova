import mongoose, { Document, Schema } from "mongoose";

export interface RefreshSessionDocument extends Document {
  userId: mongoose.Types.ObjectId;
  tokenHash: string;
  tokenFamily: string;
  expiresAt: Date;
  revokedAt?: Date | null;
  replacedByHash?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const refreshSessionSchema = new Schema<RefreshSessionDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    tokenFamily: {
      type: String,
      required: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    replacedByHash: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: null,
    },
    ipAddress: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Automatically expire stale refresh session records after their TTL passes
refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
refreshSessionSchema.index({ userId: 1, revokedAt: 1 });

const RefreshSessionModel = mongoose.model<RefreshSessionDocument>(
  "RefreshSession",
  refreshSessionSchema
);

export default RefreshSessionModel;

