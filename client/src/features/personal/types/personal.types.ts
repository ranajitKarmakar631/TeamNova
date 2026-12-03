export type TodoCategoryType = "My Tasks" | "Errands" | "Learning" | "Finance";

export interface PersonalTodo {
  _id: string;
  userId: string;
  title: string;
  details?: string;
  category: TodoCategoryType;
  dueDate?: string | null;
  starred: boolean;
  completed: boolean;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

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

export interface PersonalNote {
  _id: string;
  userId: string;
  title: string;
  body: string;
  isChecklist: boolean;
  checklist: ChecklistItem[];
  color: NoteColorType;
  pinned: boolean;
  label: string;
  attachment?: NoteAttachment | null;
  createdAt: string;
  updatedAt: string;
}

export type ReminderRecurrenceType = "One-time" | "Daily" | "Weekly" | "Monthly";

export interface PersonalReminder {
  _id: string;
  userId: string;
  title: string;
  remindAt: string;
  recurrence: ReminderRecurrenceType;
  category: string;
  important: boolean;
  dismissed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PersonalMetrics {
  activeTodos: number;
  reminders: number;
  totalNotes: number;
  attachments: number;
}

export interface PersonalOverview {
  todos: PersonalTodo[];
  completedTodos: PersonalTodo[];
  pinnedNotes: PersonalNote[];
  otherNotes: PersonalNote[];
  reminders: PersonalReminder[];
  metrics: PersonalMetrics;
}

export interface CreateTodoPayload {
  title: string;
  details?: string;
  category?: TodoCategoryType;
  dueDate?: string | null;
  starred?: boolean;
}

export interface UpdateTodoPayload {
  id: string;
  data: Partial<{
    title: string;
    details: string;
    category: TodoCategoryType;
    dueDate: string | null;
    starred: boolean;
    completed: boolean;
  }>;
}

export interface CreateNotePayload {
  title?: string;
  body?: string;
  isChecklist?: boolean;
  checklist?: ChecklistItem[];
  color?: NoteColorType;
  pinned?: boolean;
  label?: string;
  attachment?: NoteAttachment | null;
}

export interface UpdateNotePayload {
  id: string;
  data: Partial<{
    title: string;
    body: string;
    isChecklist: boolean;
    checklist: ChecklistItem[];
    color: NoteColorType;
    pinned: boolean;
    label: string;
    attachment: NoteAttachment | null;
  }>;
}

export interface CreateReminderPayload {
  title: string;
  remindAt: string;
  recurrence?: ReminderRecurrenceType;
  category?: string;
  important?: boolean;
}

export interface UpdateReminderPayload {
  id: string;
  data: Partial<{
    title: string;
    remindAt: string;
    recurrence: ReminderRecurrenceType;
    category: string;
    important: boolean;
    dismissed: boolean;
  }>;
}
