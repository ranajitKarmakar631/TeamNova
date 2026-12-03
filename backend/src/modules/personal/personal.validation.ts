import { z } from "zod";

// ID Schema
export const objectIdSchema = z
  .string()
  .trim()
  .min(1, "ID is required")
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ObjectId");

// ==========================================
// Todo Validation Schemas
// ==========================================
export const todoCategoryEnum = z.enum([
  "My Tasks",
  "Errands",
  "Learning",
  "Finance",
]);

export const createTodoSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(255),
  details: z.string().trim().optional().default(""),
  category: todoCategoryEnum.optional().default("My Tasks"),
  dueDate: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine((val) => !val || !isNaN(Date.parse(val)), {
      message: "Invalid due date format",
    }),
  starred: z.boolean().optional().default(false),
});

export const updateTodoSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  details: z.string().trim().optional(),
  category: todoCategoryEnum.optional(),
  dueDate: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine((val) => !val || !isNaN(Date.parse(val)), {
      message: "Invalid due date format",
    }),
  starred: z.boolean().optional(),
  completed: z.boolean().optional(),
});

// ==========================================
// Note Validation Schemas
// ==========================================
export const noteColorEnum = z.enum([
  "white",
  "amber",
  "emerald",
  "sky",
  "violet",
  "rose",
]);

const checklistItemSchema = z.object({
  text: z.string().default(""),
  done: z.boolean().default(false),
});

const attachmentSchema = z
  .object({
    name: z.string().min(1),
    url: z.string().min(1),
    size: z.string(),
    mimeType: z.string(),
  })
  .nullable()
  .optional();

export const createNoteSchema = z.object({
  title: z.string().trim().max(255).optional().default("Untitled Note"),
  body: z.string().optional().default(""),
  isChecklist: z.boolean().optional().default(false),
  checklist: z.array(checklistItemSchema).optional().default([]),
  color: noteColorEnum.optional().default("white"),
  pinned: z.boolean().optional().default(false),
  label: z.string().trim().optional().default("Personal"),
  attachment: attachmentSchema,
});

export const updateNoteSchema = z.object({
  title: z.string().trim().max(255).optional(),
  body: z.string().optional(),
  isChecklist: z.boolean().optional(),
  checklist: z.array(checklistItemSchema).optional(),
  color: noteColorEnum.optional(),
  pinned: z.boolean().optional(),
  label: z.string().trim().optional(),
  attachment: attachmentSchema,
});

// ==========================================
// Reminder Validation Schemas
// ==========================================
export const reminderRecurrenceEnum = z.enum([
  "One-time",
  "Daily",
  "Weekly",
  "Monthly",
]);

export const createReminderSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(255),
  remindAt: z.string().trim().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid remindAt date format",
  }),
  recurrence: reminderRecurrenceEnum.optional().default("One-time"),
  category: z.string().trim().optional().default("Personal"),
  important: z.boolean().optional().default(false),
});

export const updateReminderSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  remindAt: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || !isNaN(Date.parse(val)), {
      message: "Invalid remindAt date format",
    }),
  recurrence: reminderRecurrenceEnum.optional(),
  category: z.string().trim().optional(),
  important: z.boolean().optional(),
  dismissed: z.boolean().optional(),
});
