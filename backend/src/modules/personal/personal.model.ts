import mongoose, { Document, Schema } from "mongoose";

// ==========================================
// 1. PersonalTodo Model
// ==========================================
export type TodoCategoryType = "My Tasks" | "Errands" | "Learning" | "Finance";

export interface PersonalTodoDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  title: string;
  details?: string;
  category: TodoCategoryType;
  dueDate?: Date | null;
  starred: boolean;
  completed: boolean;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const personalTodoSchema = new Schema<PersonalTodoDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    details: {
      type: String,
      default: "",
    },
    category: {
      type: String,
      enum: ["My Tasks", "Errands", "Learning", "Finance"],
      default: "My Tasks",
    },
    dueDate: {
      type: Date,
      default: null,
    },
    starred: {
      type: Boolean,
      default: false,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

personalTodoSchema.index({ userId: 1, completed: 1, starred: -1, createdAt: -1 });

export const PersonalTodoModel = mongoose.model<PersonalTodoDocument>(
  "PersonalTodo",
  personalTodoSchema
);

// ==========================================
// 2. PersonalNote Model
// ==========================================
export type NoteColorType = "white" | "amber" | "emerald" | "sky" | "violet" | "rose";

export interface ChecklistItem {
  text: string;
  done: boolean;
}

export interface NoteAttachment {
  name: string;
  url: string;
  size: string;
  mimeType: string;
}

export interface PersonalNoteDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  title: string;
  body: string;
  isChecklist: boolean;
  checklist: ChecklistItem[];
  color: NoteColorType;
  pinned: boolean;
  label: string;
  attachment?: NoteAttachment | null;
  createdAt: Date;
  updatedAt: Date;
}

const personalNoteSchema = new Schema<PersonalNoteDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: "Untitled Note",
      trim: true,
    },
    body: {
      type: String,
      default: "",
    },
    isChecklist: {
      type: Boolean,
      default: false,
    },
    checklist: [
      {
        text: { type: String, default: "" },
        done: { type: Boolean, default: false },
      },
    ],
    color: {
      type: String,
      enum: ["white", "amber", "emerald", "sky", "violet", "rose"],
      default: "white",
    },
    pinned: {
      type: Boolean,
      default: false,
    },
    label: {
      type: String,
      default: "Personal",
      trim: true,
    },
    attachment: {
      type: new Schema(
        {
          name: { type: String },
          url: { type: String },
          size: { type: String },
          mimeType: { type: String },
        },
        { _id: false }
      ),
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

personalNoteSchema.index({ userId: 1, pinned: -1, updatedAt: -1 });

export const PersonalNoteModel = mongoose.model<PersonalNoteDocument>(
  "PersonalNote",
  personalNoteSchema
);

// ==========================================
// 3. PersonalReminder Model
// ==========================================
export type ReminderRecurrenceType = "One-time" | "Daily" | "Weekly" | "Monthly";

export interface PersonalReminderDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  title: string;
  remindAt: Date;
  recurrence: ReminderRecurrenceType;
  category: string;
  important: boolean;
  dismissed: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const personalReminderSchema = new Schema<PersonalReminderDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    remindAt: {
      type: Date,
      required: true,
    },
    recurrence: {
      type: String,
      enum: ["One-time", "Daily", "Weekly", "Monthly"],
      default: "One-time",
    },
    category: {
      type: String,
      default: "Personal",
      trim: true,
    },
    important: {
      type: Boolean,
      default: false,
    },
    dismissed: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

personalReminderSchema.index({ userId: 1, dismissed: 1, remindAt: 1 });

export const PersonalReminderModel = mongoose.model<PersonalReminderDocument>(
  "PersonalReminder",
  personalReminderSchema
);
