import { z } from "zod";
import mongoose from "mongoose";

const isHttpUrl = (val: string) => {
  try {
    const parsed = new URL(val);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

export const commentIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.isValidObjectId(val), "Invalid comment ID");

export const attachmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Attachment name is required")
    .max(256, "Attachment name too long"),
  url: z
    .string()
    .trim()
    .url("Attachment must be a valid URL")
    .max(2048, "URL too long")
    .refine(isHttpUrl, "Attachment URL must use http or https"),
  size: z
    .number()
    .nonnegative()
    .max(10 * 1024 * 1024, "Attachment cannot exceed 10MB")
    .optional(),
  type: z
    .string()
    .trim()
    .max(128)
    .optional(),
});

// Maximum allowable mentions per comment to prevent DB & notification flooding
export const MAX_MENTIONS_PER_COMMENT = 20;
export const MAX_ATTACHMENTS_PER_COMMENT = 5;
export const MAX_CONTENT_LENGTH_BYTES = 64 * 1024; // 64KB

export const createCommentSchema = z.object({
  content: z.union([
    z
      .string()
      .trim()
      .min(1, "Comment content cannot be empty")
      .max(MAX_CONTENT_LENGTH_BYTES, "Comment exceeds maximum allowed size"),
    z
      .record(z.any())
      .refine(
        (val) => JSON.stringify(val).length <= MAX_CONTENT_LENGTH_BYTES,
        "Comment AST exceeds maximum allowed size"
      ),
  ]),
  parentId: z.string().trim().nullable().optional(),
  mentions: z
    .array(z.string().trim().min(1))
    .max(
      MAX_MENTIONS_PER_COMMENT,
      `Cannot mention more than ${MAX_MENTIONS_PER_COMMENT} users per comment`
    )
    .optional()
    .default([]),
  attachments: z
    .array(attachmentSchema)
    .max(
      MAX_ATTACHMENTS_PER_COMMENT,
      `Cannot attach more than ${MAX_ATTACHMENTS_PER_COMMENT} files per comment`
    )
    .optional()
    .default([]),
  idempotencyKey: z.string().trim().max(128).optional(),
});

export const updateCommentSchema = z.object({
  content: z.union([
    z
      .string()
      .trim()
      .min(1, "Comment content cannot be empty")
      .max(MAX_CONTENT_LENGTH_BYTES, "Comment exceeds maximum allowed size"),
    z
      .record(z.any())
      .refine(
        (val) => JSON.stringify(val).length <= MAX_CONTENT_LENGTH_BYTES,
        "Comment AST exceeds maximum allowed size"
      ),
  ]),
  expectedEditVersion: z.number().int().positive().optional(),
});

export const toggleReactionSchema = z.object({
  emoji: z
    .string()
    .trim()
    .min(1, "Emoji is required")
    .max(32, "Invalid emoji format"),
});

export const getCommentsQuerySchema = z.object({
  pageNumber: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
  cursor: z.string().trim().optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  parentId: z.string().trim().nullable().optional(),
});
