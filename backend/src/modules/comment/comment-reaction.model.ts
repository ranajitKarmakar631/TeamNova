import mongoose, { Document, Schema } from "mongoose";

export interface CommentReactionDocument extends Document {
  commentId: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  emoji: string;
  createdAt: Date;
  updatedAt: Date;
}

const commentReactionSchema = new Schema<CommentReactionDocument>(
  {
    commentId: {
      type: Schema.Types.ObjectId,
      ref: "Comment",
      required: true,
      index: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: "Task",
      required: true,
      index: true,
    },
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    emoji: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },
  },
  {
    timestamps: true,
  }
);

// 1. Strict uniqueness: One user can only react once per emoji on a comment
commentReactionSchema.index(
  { commentId: 1, userId: 1, emoji: 1 },
  { unique: true }
);

// 2. Fast retrieval of all reactions for a specific comment (for aggregated summaries)
commentReactionSchema.index({ commentId: 1, emoji: 1 });

// 3. User activity / multi-tenant audit
commentReactionSchema.index({ workspaceId: 1, userId: 1, createdAt: -1 });

const CommentReactionModel = mongoose.model<CommentReactionDocument>(
  "CommentReaction",
  commentReactionSchema
);

export default CommentReactionModel;
