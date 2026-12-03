import mongoose from "mongoose";
import {
  PersonalNoteModel,
  PersonalReminderModel,
  PersonalTodoModel,
} from "./personal.model";
import { NotFoundException } from "../../common/utils/appError";
import { z } from "zod";
import {
  createNoteSchema,
  createReminderSchema,
  createTodoSchema,
  updateNoteSchema,
  updateReminderSchema,
  updateTodoSchema,
} from "./personal.validation";

export type CreateTodoInput = z.infer<typeof createTodoSchema>;
export type UpdateTodoInput = z.infer<typeof updateTodoSchema>;
export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;
export type CreateReminderInput = z.infer<typeof createReminderSchema>;
export type UpdateReminderInput = z.infer<typeof updateReminderSchema>;

// ==========================================
// 1. Overview Service
// ==========================================
export const getPersonalOverviewService = async (userId: string) => {
  const userObjectId = new mongoose.Types.ObjectId(userId);

  const [
    todos,
    completedTodos,
    pinnedNotes,
    otherNotes,
    reminders,
    attachmentCount,
  ] = await Promise.all([
    // Active todos sorted by starred first, then latest created
    PersonalTodoModel.find({
      userId: userObjectId,
      completed: false,
    }).sort({ starred: -1, createdAt: -1 }),

    // Recent completed todos
    PersonalTodoModel.find({
      userId: userObjectId,
      completed: true,
    })
      .sort({ completedAt: -1, updatedAt: -1 })
      .limit(50),

    // Pinned notes
    PersonalNoteModel.find({
      userId: userObjectId,
      pinned: true,
    }).sort({ updatedAt: -1 }),

    // Unpinned notes
    PersonalNoteModel.find({
      userId: userObjectId,
      pinned: false,
    }).sort({ updatedAt: -1 }),

    // Active reminders sorted chronologically
    PersonalReminderModel.find({
      userId: userObjectId,
      dismissed: false,
    }).sort({ remindAt: 1 }),

    // Count of notes with attachments
    PersonalNoteModel.countDocuments({
      userId: userObjectId,
      "attachment.url": { $exists: true, $ne: null },
    }),
  ]);

  const metrics = {
    activeTodos: todos.length,
    reminders: reminders.length,
    totalNotes: pinnedNotes.length + otherNotes.length,
    attachments: attachmentCount,
  };

  return {
    todos,
    completedTodos,
    pinnedNotes,
    otherNotes,
    reminders,
    metrics,
  };
};

// ==========================================
// 2. Personal To-Dos Services
// ==========================================
export const createPersonalTodoService = async (
  userId: string,
  data: CreateTodoInput
) => {
  const todo = await PersonalTodoModel.create({
    userId: new mongoose.Types.ObjectId(userId),
    title: data.title,
    details: data.details || "",
    category: data.category,
    dueDate: data.dueDate ? new Date(data.dueDate) : null,
    starred: data.starred ?? false,
    completed: false,
  });

  return todo;
};

export const updatePersonalTodoService = async (
  userId: string,
  todoId: string,
  data: UpdateTodoInput
) => {
  const updatePayload: Record<string, any> = {};

  if (data.title !== undefined) updatePayload.title = data.title;
  if (data.details !== undefined) updatePayload.details = data.details;
  if (data.category !== undefined) updatePayload.category = data.category;
  if (data.dueDate !== undefined) {
    updatePayload.dueDate = data.dueDate ? new Date(data.dueDate) : null;
  }
  if (data.starred !== undefined) updatePayload.starred = data.starred;
  if (data.completed !== undefined) {
    updatePayload.completed = data.completed;
    updatePayload.completedAt = data.completed ? new Date() : null;
  }

  const todo = await PersonalTodoModel.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(todoId), userId: new mongoose.Types.ObjectId(userId) },
    { $set: updatePayload },
    { new: true }
  );

  if (!todo) {
    throw new NotFoundException("To-do not found");
  }

  return todo;
};

export const deletePersonalTodoService = async (
  userId: string,
  todoId: string
) => {
  const result = await PersonalTodoModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(todoId),
    userId: new mongoose.Types.ObjectId(userId),
  });

  if (!result) {
    throw new NotFoundException("To-do not found");
  }

  return { success: true };
};

// ==========================================
// 3. Personal Notes Services
// ==========================================
export const createPersonalNoteService = async (
  userId: string,
  data: CreateNoteInput
) => {
  const note = await PersonalNoteModel.create({
    userId: new mongoose.Types.ObjectId(userId),
    title: data.title || "Untitled Note",
    body: data.body || "",
    isChecklist: data.isChecklist ?? false,
    checklist: data.checklist || [],
    color: data.color || "white",
    pinned: data.pinned ?? false,
    label: data.label || "Personal",
    attachment: data.attachment || null,
  });

  return note;
};

export const updatePersonalNoteService = async (
  userId: string,
  noteId: string,
  data: UpdateNoteInput
) => {
  const updatePayload: Record<string, any> = {};

  if (data.title !== undefined) updatePayload.title = data.title;
  if (data.body !== undefined) updatePayload.body = data.body;
  if (data.isChecklist !== undefined) updatePayload.isChecklist = data.isChecklist;
  if (data.checklist !== undefined) updatePayload.checklist = data.checklist;
  if (data.color !== undefined) updatePayload.color = data.color;
  if (data.pinned !== undefined) updatePayload.pinned = data.pinned;
  if (data.label !== undefined) updatePayload.label = data.label;
  if (data.attachment !== undefined) updatePayload.attachment = data.attachment;

  const note = await PersonalNoteModel.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(noteId), userId: new mongoose.Types.ObjectId(userId) },
    { $set: updatePayload },
    { new: true }
  );

  if (!note) {
    throw new NotFoundException("Note not found");
  }

  return note;
};

export const deletePersonalNoteService = async (
  userId: string,
  noteId: string
) => {
  const result = await PersonalNoteModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(noteId),
    userId: new mongoose.Types.ObjectId(userId),
  });

  if (!result) {
    throw new NotFoundException("Note not found");
  }

  return { success: true };
};

// ==========================================
// 4. Personal Reminders Services
// ==========================================
export const createPersonalReminderService = async (
  userId: string,
  data: CreateReminderInput
) => {
  const reminder = await PersonalReminderModel.create({
    userId: new mongoose.Types.ObjectId(userId),
    title: data.title,
    remindAt: new Date(data.remindAt),
    recurrence: data.recurrence || "One-time",
    category: data.category || "Personal",
    important: data.important ?? false,
    dismissed: false,
  });

  return reminder;
};

export const calculateNextReminderOccurrence = (
  currentRemindAt: Date,
  recurrence: "Daily" | "Weekly" | "Monthly",
  relativeTo: Date = new Date()
): Date => {
  const originalDay = currentRemindAt.getDate();
  const nextDate = new Date(currentRemindAt);

  do {
    if (recurrence === "Daily") {
      nextDate.setDate(nextDate.getDate() + 1);
    } else if (recurrence === "Weekly") {
      nextDate.setDate(nextDate.getDate() + 7);
    } else if (recurrence === "Monthly") {
      const targetYear = nextDate.getFullYear();
      const targetMonth = nextDate.getMonth() + 1;
      const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const dayToSet = Math.min(originalDay, daysInTargetMonth);
      nextDate.setDate(1);
      nextDate.setMonth(targetMonth);
      nextDate.setDate(dayToSet);
    }
  } while (nextDate.getTime() <= relativeTo.getTime());

  return nextDate;
};

export const dismissPersonalReminderService = async (
  userId: string,
  reminderId: string
) => {
  const reminder = await PersonalReminderModel.findOne({
    _id: new mongoose.Types.ObjectId(reminderId),
    userId: new mongoose.Types.ObjectId(userId),
  });

  if (!reminder) {
    throw new NotFoundException("Reminder not found");
  }

  if (reminder.recurrence === "One-time") {
    reminder.dismissed = true;
  } else {
    reminder.remindAt = calculateNextReminderOccurrence(
      reminder.remindAt,
      reminder.recurrence
    );
  }

  await reminder.save();
  return reminder;
};

export const updatePersonalReminderService = async (
  userId: string,
  reminderId: string,
  data: UpdateReminderInput
) => {
  const updatePayload: Record<string, any> = {};

  if (data.title !== undefined) updatePayload.title = data.title;
  if (data.remindAt !== undefined && data.remindAt) {
    updatePayload.remindAt = new Date(data.remindAt);
  }
  if (data.recurrence !== undefined) updatePayload.recurrence = data.recurrence;
  if (data.category !== undefined) updatePayload.category = data.category;
  if (data.important !== undefined) updatePayload.important = data.important;
  if (data.dismissed !== undefined) updatePayload.dismissed = data.dismissed;

  const reminder = await PersonalReminderModel.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(reminderId), userId: new mongoose.Types.ObjectId(userId) },
    { $set: updatePayload },
    { new: true }
  );

  if (!reminder) {
    throw new NotFoundException("Reminder not found");
  }

  return reminder;
};

export const deletePersonalReminderService = async (
  userId: string,
  reminderId: string
) => {
  const result = await PersonalReminderModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(reminderId),
    userId: new mongoose.Types.ObjectId(userId),
  });

  if (!result) {
    throw new NotFoundException("Reminder not found");
  }

  return { success: true };
};
