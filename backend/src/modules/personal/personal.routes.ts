import { Router } from "express";
import {
  createPersonalNoteController,
  createPersonalReminderController,
  createPersonalTodoController,
  deletePersonalNoteController,
  deletePersonalReminderController,
  deletePersonalTodoController,
  dismissPersonalReminderController,
  getPersonalOverviewController,
  updatePersonalNoteController,
  updatePersonalReminderController,
  updatePersonalTodoController,
} from "./personal.controller";

const personalRoutes = Router();

// Overview
personalRoutes.get("/overview", getPersonalOverviewController);

// To-Dos
personalRoutes.post("/todos", createPersonalTodoController);
personalRoutes.patch("/todos/:id", updatePersonalTodoController);
personalRoutes.delete("/todos/:id", deletePersonalTodoController);

// Notes
personalRoutes.post("/notes", createPersonalNoteController);
personalRoutes.patch("/notes/:id", updatePersonalNoteController);
personalRoutes.delete("/notes/:id", deletePersonalNoteController);

// Reminders
personalRoutes.post("/reminders", createPersonalReminderController);
personalRoutes.patch("/reminders/:id/dismiss", dismissPersonalReminderController);
personalRoutes.patch("/reminders/:id", updatePersonalReminderController);
personalRoutes.delete("/reminders/:id", deletePersonalReminderController);

export default personalRoutes;
export { personalRoutes };
