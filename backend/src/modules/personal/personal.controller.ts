import { Request, Response } from "express";
import { asyncHandler } from "../../common/middlewares/asyncHandler.middleware";
import { HTTPSTATUS } from "../../config/http.config";
import { UnauthorizedException } from "../../common/utils/appError";
import {
  createNoteSchema,
  createReminderSchema,
  createTodoSchema,
  objectIdSchema,
  updateNoteSchema,
  updateReminderSchema,
  updateTodoSchema,
} from "./personal.validation";
import {
  createPersonalNoteService,
  createPersonalReminderService,
  createPersonalTodoService,
  deletePersonalNoteService,
  deletePersonalReminderService,
  deletePersonalTodoService,
  dismissPersonalReminderService,
  getPersonalOverviewService,
  updatePersonalNoteService,
  updatePersonalReminderService,
  updatePersonalTodoService,
} from "./personal.service";

const getUserId = (req: Request): string => {
  const userId = req.user?._id?.toString() || req.user?._id;
  if (!userId) {
    throw new UnauthorizedException("User not authenticated");
  }
  return userId;
};

// ==========================================
// 1. Overview Controller
// ==========================================
export const getPersonalOverviewController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = getUserId(req);
    const overview = await getPersonalOverviewService(userId);

    return res.status(HTTPSTATUS.OK).json({
      message: "Personal overview fetched successfully",
      overview,
    });
  }
);

// ==========================================
// 2. Personal To-Dos Controllers
// ==========================================
export const createPersonalTodoController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = getUserId(req);
    const body = createTodoSchema.parse(req.body);
    const todo = await createPersonalTodoService(userId, body);

    return res.status(HTTPSTATUS.CREATED).json({
      message: "To-do created successfully",
      todo,
    });
  }
);

export const updatePersonalTodoController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = getUserId(req);
    const todoId = objectIdSchema.parse(req.params.id);
    const body = updateTodoSchema.parse(req.body);

    const todo = await updatePersonalTodoService(userId, todoId, body);

    return res.status(HTTPSTATUS.OK).json({
      message: "To-do updated successfully",
      todo,
    });
  }
);

export const deletePersonalTodoController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = getUserId(req);
    const todoId = objectIdSchema.parse(req.params.id);

    await deletePersonalTodoService(userId, todoId);

    return res.status(HTTPSTATUS.OK).json({
      message: "To-do deleted successfully",
    });
  }
);

// ==========================================
// 3. Personal Notes Controllers
// ==========================================
export const createPersonalNoteController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = getUserId(req);
    const body = createNoteSchema.parse(req.body);
    const note = await createPersonalNoteService(userId, body);

    return res.status(HTTPSTATUS.CREATED).json({
      message: "Note created successfully",
      note,
    });
  }
);

export const updatePersonalNoteController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = getUserId(req);
    const noteId = objectIdSchema.parse(req.params.id);
    const body = updateNoteSchema.parse(req.body);

    const note = await updatePersonalNoteService(userId, noteId, body);

    return res.status(HTTPSTATUS.OK).json({
      message: "Note updated successfully",
      note,
    });
  }
);

export const deletePersonalNoteController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = getUserId(req);
    const noteId = objectIdSchema.parse(req.params.id);

    await deletePersonalNoteService(userId, noteId);

    return res.status(HTTPSTATUS.OK).json({
      message: "Note deleted successfully",
    });
  }
);

// ==========================================
// 4. Personal Reminders Controllers
// ==========================================
export const createPersonalReminderController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = getUserId(req);
    const body = createReminderSchema.parse(req.body);
    const reminder = await createPersonalReminderService(userId, body);

    return res.status(HTTPSTATUS.CREATED).json({
      message: "Reminder created successfully",
      reminder,
    });
  }
);

export const dismissPersonalReminderController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = getUserId(req);
    const reminderId = objectIdSchema.parse(req.params.id);

    const reminder = await dismissPersonalReminderService(userId, reminderId);

    return res.status(HTTPSTATUS.OK).json({
      message: "Reminder dismissed successfully",
      reminder,
    });
  }
);

export const updatePersonalReminderController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = getUserId(req);
    const reminderId = objectIdSchema.parse(req.params.id);
    const body = updateReminderSchema.parse(req.body);

    const reminder = await updatePersonalReminderService(userId, reminderId, body);

    return res.status(HTTPSTATUS.OK).json({
      message: "Reminder updated successfully",
      reminder,
    });
  }
);

export const deletePersonalReminderController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = getUserId(req);
    const reminderId = objectIdSchema.parse(req.params.id);

    await deletePersonalReminderService(userId, reminderId);

    return res.status(HTTPSTATUS.OK).json({
      message: "Reminder deleted successfully",
    });
  }
);
