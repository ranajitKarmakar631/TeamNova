import mongoose, { Document, Schema } from "mongoose";

export interface IReaction {
  emoji: string;
  users: mongoose.Types.ObjectId[];
}

export interface IAttachment {
  name: string;
  url: string;
  size?: number;
  type?: string;
}

export type CommentContentFormat = "lexical" | "plaintext" | "encrypted";

export interface CommentDocument extends Document {
  _id: mongoose.Types.ObjectId;
  task: mongoose.Types.ObjectId;
  workspace: mongoose.Types.ObjectId;
  project: mongoose.Types.ObjectId;
  author: mongoose.Types.ObjectId;
  content: any;
  contentFormat: CommentContentFormat;
  contentVersion: number;
  parentId: mongoose.Types.ObjectId | null;
  rootParentId: mongoose.Types.ObjectId | null;
  directReplyCount: number;
  totalReplyCount: number;
  replyCount: number; // Kept for backward compatibility
  mentions: mongoose.Types.ObjectId[];
  attachments: IAttachment[];
  reactions: IReaction[]; // Kept for backward compatibility and fast read projection
  isEdited: boolean;
  editedAt: Date | null;
  editVersion: number;
  isDeleted: boolean;
  deletedAt: Date | null;
  deletedBy: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const reactionSchema = new Schema<IReaction>(
  {
    emoji: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },
    users: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],
  },
  { _id: false }
);

const attachmentSchema = new Schema<IAttachment>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 256,
    },
    url: {
      type: String,
      required: true,
      trim: true,
    },
    size: {
      type: Number,
      default: 0,
      max: 100 * 1024 * 1024, // 100MB hard limit per file
    },
    type: {
      type: String,
      default: "application/octet-stream",
      trim: true,
    },
  },
  { _id: false }
);

const commentSchema = new Schema<CommentDocument>(
  {
    task: {
      type: Schema.Types.ObjectId,
      ref: "Task",
      required: true,
      index: true,
    },
    workspace: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    project: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    author: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    content: {
      type: Schema.Types.Mixed,
      required: true,
    },
    contentFormat: {
      type: String,
      enum: ["lexical", "plaintext", "encrypted"],
      default: "lexical",
    },
    contentVersion: {
      type: Number,
      default: 1,
    },
    parentId: {
      type: Schema.Types.ObjectId,
      ref: "Comment",
      default: null,
      index: true,
    },
    rootParentId: {
      type: Schema.Types.ObjectId,
      ref: "Comment",
      default: null,
      index: true,
    },
    directReplyCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalReplyCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    replyCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    mentions: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    attachments: {
      type: [attachmentSchema],
      default: [],
    },
    reactions: {
      type: [reactionSchema],
      default: [],
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
    editedAt: {
      type: Date,
      default: null,
    },
    editVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// High-Performance Compound Indexes:
// 1. Scalable top-level comments retrieval (deterministic cursor sorting)
commentSchema.index({ task: 1, parentId: 1, createdAt: -1, _id: -1 });
commentSchema.index({ task: 1, parentId: 1, createdAt: 1, _id: 1 });

// 2. Thread replies retrieval
commentSchema.index({ rootParentId: 1, createdAt: 1, _id: 1 });
commentSchema.index({ parentId: 1, createdAt: 1, _id: 1 });

// 3. Multi-tenant workspace audit & user activity
commentSchema.index({ workspace: 1, author: 1, createdAt: -1 });

// 4. Cascade task deletion / query
commentSchema.index({ task: 1, createdAt: -1 });
commentSchema.index({ workspace: 1, task: 1, isDeleted: 1 });

const CommentModel = mongoose.model<CommentDocument>("Comment", commentSchema);

export default CommentModel;
