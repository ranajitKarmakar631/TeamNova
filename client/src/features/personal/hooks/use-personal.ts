import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { personalKeys } from "../personal.keys";
import {
  createPersonalNoteApi,
  createPersonalReminderApi,
  createPersonalTodoApi,
  deletePersonalNoteApi,
  deletePersonalReminderApi,
  deletePersonalTodoApi,
  dismissPersonalReminderApi,
  getPersonalOverviewApi,
  updatePersonalNoteApi,
  updatePersonalReminderApi,
  updatePersonalTodoApi,
} from "../api/personal.api";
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
// 1. Overview Query
// ==========================================
export const usePersonalOverviewQuery = () => {
  return useQuery({
    queryKey: personalKeys.overview(),
    queryFn: getPersonalOverviewApi,
    staleTime: 1000 * 30, // 30 seconds
  });
};

// ==========================================
// 2. To-Dos Mutations
// ==========================================
export const useCreateTodoMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTodoPayload) => createPersonalTodoApi(data),
    onMutate: async (newTodoData) => {
      await queryClient.cancelQueries({ queryKey: personalKeys.overview() });
      const previousData = queryClient.getQueryData<{
        message: string;
        overview: PersonalOverview;
      }>(personalKeys.overview());

      if (previousData) {
        const optimisticTodo: PersonalTodo = {
          _id: `temp-${Date.now()}`,
          userId: "current-user",
          title: newTodoData.title,
          details: newTodoData.details || "",
          category: newTodoData.category || "My Tasks",
          dueDate: newTodoData.dueDate || null,
          starred: newTodoData.starred ?? false,
          completed: false,
          completedAt: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        const updatedTodos = [optimisticTodo, ...previousData.overview.todos];

        queryClient.setQueryData(personalKeys.overview(), {
          ...previousData,
          overview: {
            ...previousData.overview,
            todos: updatedTodos,
            metrics: {
              ...previousData.overview.metrics,
              activeTodos: updatedTodos.length,
            },
          },
        });
      }

      return { previousData };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(personalKeys.overview(), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: personalKeys.overview() });
    },
  });
};

export const useUpdateTodoMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateTodoPayload) => updatePersonalTodoApi(payload),
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: personalKeys.overview() });
      const previousData = queryClient.getQueryData<{
        message: string;
        overview: PersonalOverview;
      }>(personalKeys.overview());

      if (previousData) {
        const currentTodos = previousData.overview.todos;
        const currentCompleted = previousData.overview.completedTodos;

        const targetTodo =
          currentTodos.find((t) => t._id === id) ||
          currentCompleted.find((t) => t._id === id);

        if (targetTodo) {
          const updatedTodo: PersonalTodo = {
            ...targetTodo,
            ...data,
            dueDate: data.dueDate !== undefined ? data.dueDate : targetTodo.dueDate,
            completedAt:
              data.completed === true
                ? new Date().toISOString()
                : data.completed === false
                ? null
                : targetTodo.completedAt,
            updatedAt: new Date().toISOString(),
          };

          let nextTodos = currentTodos;
          let nextCompleted = currentCompleted;

          if (data.completed === true) {
            nextTodos = currentTodos.filter((t) => t._id !== id);
            nextCompleted = [updatedTodo, ...currentCompleted.filter((t) => t._id !== id)];
          } else if (data.completed === false) {
            nextCompleted = currentCompleted.filter((t) => t._id !== id);
            nextTodos = [updatedTodo, ...currentTodos.filter((t) => t._id !== id)];
          } else {
            nextTodos = currentTodos.map((t) => (t._id === id ? updatedTodo : t));
            nextCompleted = currentCompleted.map((t) => (t._id === id ? updatedTodo : t));
          }

          queryClient.setQueryData(personalKeys.overview(), {
            ...previousData,
            overview: {
              ...previousData.overview,
              todos: nextTodos,
              completedTodos: nextCompleted,
              metrics: {
                ...previousData.overview.metrics,
                activeTodos: nextTodos.length,
              },
            },
          });
        }
      }

      return { previousData };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(personalKeys.overview(), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: personalKeys.overview() });
    },
  });
};

export const useDeleteTodoMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deletePersonalTodoApi(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: personalKeys.overview() });
      const previousData = queryClient.getQueryData<{
        message: string;
        overview: PersonalOverview;
      }>(personalKeys.overview());

      if (previousData) {
        const nextTodos = previousData.overview.todos.filter((t) => t._id !== id);
        const nextCompleted = previousData.overview.completedTodos.filter(
          (t) => t._id !== id
        );

        queryClient.setQueryData(personalKeys.overview(), {
          ...previousData,
          overview: {
            ...previousData.overview,
            todos: nextTodos,
            completedTodos: nextCompleted,
            metrics: {
              ...previousData.overview.metrics,
              activeTodos: nextTodos.length,
            },
          },
        });
      }

      return { previousData };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(personalKeys.overview(), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: personalKeys.overview() });
    },
  });
};

// ==========================================
// 3. Notes Mutations
// ==========================================
export const useCreateNoteMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateNotePayload) => createPersonalNoteApi(data),
    onMutate: async (newNoteData) => {
      await queryClient.cancelQueries({ queryKey: personalKeys.overview() });
      const previousData = queryClient.getQueryData<{
        message: string;
        overview: PersonalOverview;
      }>(personalKeys.overview());

      if (previousData) {
        const optimisticNote: PersonalNote = {
          _id: `temp-${Date.now()}`,
          userId: "current-user",
          title: newNoteData.title || "Untitled Note",
          body: newNoteData.body || "",
          isChecklist: newNoteData.isChecklist ?? false,
          checklist: newNoteData.checklist || [],
          color: newNoteData.color || "white",
          pinned: newNoteData.pinned ?? false,
          label: newNoteData.label || "Personal",
          attachment: newNoteData.attachment || null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        const nextPinned = optimisticNote.pinned
          ? [optimisticNote, ...previousData.overview.pinnedNotes]
          : previousData.overview.pinnedNotes;

        const nextOthers = !optimisticNote.pinned
          ? [optimisticNote, ...previousData.overview.otherNotes]
          : previousData.overview.otherNotes;

        const totalNotes = nextPinned.length + nextOthers.length;
        const totalAttachments =
          (previousData.overview.metrics?.attachments || 0) +
          (optimisticNote.attachment?.url ? 1 : 0);

        queryClient.setQueryData(personalKeys.overview(), {
          ...previousData,
          overview: {
            ...previousData.overview,
            pinnedNotes: nextPinned,
            otherNotes: nextOthers,
            metrics: {
              ...previousData.overview.metrics,
              totalNotes,
              attachments: totalAttachments,
            },
          },
        });
      }

      return { previousData };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(personalKeys.overview(), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: personalKeys.overview() });
    },
  });
};

export const useUpdateNoteMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateNotePayload) => updatePersonalNoteApi(payload),
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: personalKeys.overview() });
      const previousData = queryClient.getQueryData<{
        message: string;
        overview: PersonalOverview;
      }>(personalKeys.overview());

      if (previousData) {
        const currentPinned = previousData.overview.pinnedNotes;
        const currentOthers = previousData.overview.otherNotes;

        const targetNote =
          currentPinned.find((n) => n._id === id) ||
          currentOthers.find((n) => n._id === id);

        if (targetNote) {
          const updatedNote: PersonalNote = {
            ...targetNote,
            ...data,
            updatedAt: new Date().toISOString(),
          };

          let nextPinned = currentPinned.filter((n) => n._id !== id);
          let nextOthers = currentOthers.filter((n) => n._id !== id);

          const isPinned =
            data.pinned !== undefined ? data.pinned : targetNote.pinned;

          if (isPinned) {
            nextPinned = [updatedNote, ...nextPinned];
          } else {
            nextOthers = [updatedNote, ...nextOthers];
          }

          const totalAttachments =
            nextPinned.filter((n) => n.attachment?.url).length +
            nextOthers.filter((n) => n.attachment?.url).length;

          queryClient.setQueryData(personalKeys.overview(), {
            ...previousData,
            overview: {
              ...previousData.overview,
              pinnedNotes: nextPinned,
              otherNotes: nextOthers,
              metrics: {
                ...previousData.overview.metrics,
                totalNotes: nextPinned.length + nextOthers.length,
                attachments: totalAttachments,
              },
            },
          });
        }
      }

      return { previousData };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(personalKeys.overview(), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: personalKeys.overview() });
    },
  });
};

export const useDeleteNoteMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deletePersonalNoteApi(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: personalKeys.overview() });
      const previousData = queryClient.getQueryData<{
        message: string;
        overview: PersonalOverview;
      }>(personalKeys.overview());

      if (previousData) {
        const nextPinned = previousData.overview.pinnedNotes.filter(
          (n) => n._id !== id
        );
        const nextOthers = previousData.overview.otherNotes.filter(
          (n) => n._id !== id
        );

        const totalAttachments =
          nextPinned.filter((n) => n.attachment?.url).length +
          nextOthers.filter((n) => n.attachment?.url).length;

        queryClient.setQueryData(personalKeys.overview(), {
          ...previousData,
          overview: {
            ...previousData.overview,
            pinnedNotes: nextPinned,
            otherNotes: nextOthers,
            metrics: {
              ...previousData.overview.metrics,
              totalNotes: nextPinned.length + nextOthers.length,
              attachments: totalAttachments,
            },
          },
        });
      }

      return { previousData };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(personalKeys.overview(), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: personalKeys.overview() });
    },
  });
};

// ==========================================
// 4. Reminders Mutations
// ==========================================
export const useCreateReminderMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateReminderPayload) => createPersonalReminderApi(data),
    onMutate: async (newReminderData) => {
      await queryClient.cancelQueries({ queryKey: personalKeys.overview() });
      const previousData = queryClient.getQueryData<{
        message: string;
        overview: PersonalOverview;
      }>(personalKeys.overview());

      if (previousData) {
        const optimisticReminder: PersonalReminder = {
          _id: `temp-${Date.now()}`,
          userId: "current-user",
          title: newReminderData.title,
          remindAt: newReminderData.remindAt,
          recurrence: newReminderData.recurrence || "One-time",
          category: newReminderData.category || "Personal",
          important: newReminderData.important ?? false,
          dismissed: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        const nextReminders = [...previousData.overview.reminders, optimisticReminder].sort(
          (a, b) => new Date(a.remindAt).getTime() - new Date(b.remindAt).getTime()
        );

        queryClient.setQueryData(personalKeys.overview(), {
          ...previousData,
          overview: {
            ...previousData.overview,
            reminders: nextReminders,
            metrics: {
              ...previousData.overview.metrics,
              reminders: nextReminders.length,
            },
          },
        });
      }

      return { previousData };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(personalKeys.overview(), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: personalKeys.overview() });
    },
  });
};

export const useDismissReminderMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => dismissPersonalReminderApi(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: personalKeys.overview() });
      const previousData = queryClient.getQueryData<{
        message: string;
        overview: PersonalOverview;
      }>(personalKeys.overview());

      if (previousData) {
        const targetReminder = previousData.overview.reminders.find(
          (r) => r._id === id
        );

        if (targetReminder) {
          let nextReminders: PersonalReminder[];

          if (targetReminder.recurrence === "One-time") {
            // Dismiss one-time reminder
            nextReminders = previousData.overview.reminders.filter((r) => r._id !== id);
          } else {
            // Advance recurring reminder to next occurrence
            const now = new Date();
            const origDay = new Date(targetReminder.remindAt).getDate();
            const nextDate = new Date(targetReminder.remindAt);

            do {
              if (targetReminder.recurrence === "Daily") {
                nextDate.setDate(nextDate.getDate() + 1);
              } else if (targetReminder.recurrence === "Weekly") {
                nextDate.setDate(nextDate.getDate() + 7);
              } else if (targetReminder.recurrence === "Monthly") {
                const targetYear = nextDate.getFullYear();
                const targetMonth = nextDate.getMonth() + 1;
                const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
                const dayToSet = Math.min(origDay, daysInMonth);
                nextDate.setDate(1);
                nextDate.setMonth(targetMonth);
                nextDate.setDate(dayToSet);
              }
            } while (nextDate.getTime() <= now.getTime());

            const advancedReminder: PersonalReminder = {
              ...targetReminder,
              remindAt: nextDate.toISOString(),
              updatedAt: new Date().toISOString(),
            };

            nextReminders = previousData.overview.reminders
              .map((r) => (r._id === id ? advancedReminder : r))
              .sort((a, b) => new Date(a.remindAt).getTime() - new Date(b.remindAt).getTime());
          }

          queryClient.setQueryData(personalKeys.overview(), {
            ...previousData,
            overview: {
              ...previousData.overview,
              reminders: nextReminders,
              metrics: {
                ...previousData.overview.metrics,
                reminders: nextReminders.length,
              },
            },
          });
        }
      }

      return { previousData };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(personalKeys.overview(), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: personalKeys.overview() });
    },
  });
};

export const useUpdateReminderMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateReminderPayload) =>
      updatePersonalReminderApi(payload),
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: personalKeys.overview() });
      const previousData = queryClient.getQueryData<{
        message: string;
        overview: PersonalOverview;
      }>(personalKeys.overview());

      if (previousData) {
        const nextReminders = previousData.overview.reminders
          .map((r) => (r._id === id ? { ...r, ...data, updatedAt: new Date().toISOString() } : r))
          .filter((r) => !r.dismissed)
          .sort((a, b) => new Date(a.remindAt).getTime() - new Date(b.remindAt).getTime());

        queryClient.setQueryData(personalKeys.overview(), {
          ...previousData,
          overview: {
            ...previousData.overview,
            reminders: nextReminders,
            metrics: {
              ...previousData.overview.metrics,
              reminders: nextReminders.length,
            },
          },
        });
      }

      return { previousData };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(personalKeys.overview(), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: personalKeys.overview() });
    },
  });
};

export const useDeleteReminderMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deletePersonalReminderApi(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: personalKeys.overview() });
      const previousData = queryClient.getQueryData<{
        message: string;
        overview: PersonalOverview;
      }>(personalKeys.overview());

      if (previousData) {
        const nextReminders = previousData.overview.reminders.filter((r) => r._id !== id);

        queryClient.setQueryData(personalKeys.overview(), {
          ...previousData,
          overview: {
            ...previousData.overview,
            reminders: nextReminders,
            metrics: {
              ...previousData.overview.metrics,
              reminders: nextReminders.length,
            },
          },
        });
      }

      return { previousData };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(personalKeys.overview(), context.previousData);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: personalKeys.overview() });
    },
  });
};
