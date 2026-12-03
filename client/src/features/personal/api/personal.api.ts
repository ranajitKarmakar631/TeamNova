import API from "@/lib/axios-client";
import {
  CreateNotePayload,
  CreateReminderPayload,
  CreateTodoPayload,
  PersonalNote,
  PersonalOverview,
  PersonalReminder,
  PersonalTodo,
  UpdateNotePayload,
  UpdateReminderPayload,
  UpdateTodoPayload,
} from "../types/personal.types";

// ==========================================
// 1. Overview API
// ==========================================
export const getPersonalOverviewApi = async (): Promise<{
  message: string;
  overview: PersonalOverview;
}> => {
  const response = await API.get("/personal/overview");
  return response.data;
};

// ==========================================
// 2. Personal To-Dos APIs
// ==========================================
export const createPersonalTodoApi = async (
  data: CreateTodoPayload
): Promise<{ message: string; todo: PersonalTodo }> => {
  const response = await API.post("/personal/todos", data);
  return response.data;
};

export const updatePersonalTodoApi = async ({
  id,
  data,
}: UpdateTodoPayload): Promise<{ message: string; todo: PersonalTodo }> => {
  const response = await API.patch(`/personal/todos/${id}`, data);
  return response.data;
};

export const deletePersonalTodoApi = async (
  id: string
): Promise<{ message: string }> => {
  const response = await API.delete(`/personal/todos/${id}`);
  return response.data;
};

// ==========================================
// 3. Personal Notes APIs
// ==========================================
export const createPersonalNoteApi = async (
  data: CreateNotePayload
): Promise<{ message: string; note: PersonalNote }> => {
  const response = await API.post("/personal/notes", data);
  return response.data;
};

export const updatePersonalNoteApi = async ({
  id,
  data,
}: UpdateNotePayload): Promise<{ message: string; note: PersonalNote }> => {
  const response = await API.patch(`/personal/notes/${id}`, data);
  return response.data;
};

export const deletePersonalNoteApi = async (
  id: string
): Promise<{ message: string }> => {
  const response = await API.delete(`/personal/notes/${id}`);
  return response.data;
};

// ==========================================
// 4. Personal Reminders APIs
// ==========================================
export const createPersonalReminderApi = async (
  data: CreateReminderPayload
): Promise<{ message: string; reminder: PersonalReminder }> => {
  const response = await API.post("/personal/reminders", data);
  return response.data;
};

export const dismissPersonalReminderApi = async (
  id: string
): Promise<{ message: string; reminder: PersonalReminder }> => {
  const response = await API.patch(`/personal/reminders/${id}/dismiss`);
  return response.data;
};

export const updatePersonalReminderApi = async ({
  id,
  data,
}: UpdateReminderPayload): Promise<{
  message: string;
  reminder: PersonalReminder;
}> => {
  const response = await API.patch(`/personal/reminders/${id}`, data);
  return response.data;
};

export const deletePersonalReminderApi = async (
  id: string
): Promise<{ message: string }> => {
  const response = await API.delete(`/personal/reminders/${id}`);
  return response.data;
};
