import React, { useState, useImperativeHandle, forwardRef, useRef } from "react";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PersonalTodo,
  TodoCategoryType,
} from "../types/personal.types";
import {
  useCreateTodoMutation,
  useDeleteTodoMutation,
  useUpdateTodoMutation,
} from "../hooks/use-personal";

interface PersonalTodosColumnProps {
  todos: PersonalTodo[];
  completedTodos: PersonalTodo[];
  searchQuery: string;
}

export interface PersonalTodosColumnRef {
  focusInput: () => void;
}

const CATEGORIES: TodoCategoryType[] = [
  "My Tasks",
  "Errands",
  "Learning",
  "Finance",
];

export const PersonalTodosColumn = forwardRef<
  PersonalTodosColumnRef,
  PersonalTodosColumnProps
>(({ todos, completedTodos, searchQuery }, ref) => {
  const [filter, setFilter] = useState<"All" | "Today" | "Starred">("All");
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState<TodoCategoryType>("My Tasks");
  const [newDueDate, setNewDueDate] = useState<string>("");
  const [newStarred, setNewStarred] = useState(false);
  const [isCompletedOpen, setIsCompletedOpen] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    focusInput: () => {
      inputRef.current?.focus();
    },
  }));

  const createTodoMutation = useCreateTodoMutation();
  const updateTodoMutation = useUpdateTodoMutation();
  const deleteTodoMutation = useDeleteTodoMutation();

  const handleCreateTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    let dueDateIso: string | null = null;
    if (newDueDate) {
      const [y, m, d] = newDueDate.split("-").map(Number);
      dueDateIso = new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
    }

    createTodoMutation.mutate({
      title: newTitle.trim(),
      category: newCategory,
      dueDate: dueDateIso,
      starred: newStarred,
    });

    setNewTitle("");
    setNewDueDate("");
    setNewStarred(false);
  };

  const isToday = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    const today = new Date();
    return (
      d.getDate() === today.getDate() &&
      d.getMonth() === today.getMonth() &&
      d.getFullYear() === today.getFullYear()
    );
  };

  const isOverdue = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    return d < startOfToday;
  };

  const formatDueDate = (dateStr?: string | null) => {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    if (isToday(dateStr)) return "Today";
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (
      d.getDate() === tomorrow.getDate() &&
      d.getMonth() === tomorrow.getMonth() &&
      d.getFullYear() === tomorrow.getFullYear()
    ) {
      return "Tomorrow";
    }
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
    }).format(d);
  };

  // Filter Active Todos
  const filteredTodos = todos.filter((todo) => {
    // Search query
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchTitle = todo.title.toLowerCase().includes(q);
      const matchDetails = todo.details?.toLowerCase().includes(q);
      const matchCategory = todo.category.toLowerCase().includes(q);
      if (!matchTitle && !matchDetails && !matchCategory) return false;
    }

    // Filter pill
    if (filter === "Today") {
      return isToday(todo.dueDate);
    }
    if (filter === "Starred") {
      return todo.starred;
    }
    return true;
  });

  const filteredCompletedTodos = completedTodos.filter((todo) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        todo.title.toLowerCase().includes(q) ||
        todo.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="flex flex-col bg-white rounded-xl border border-slate-200/80 shadow-2xs p-4 gap-4 h-full">
      {/* Header & Filter Pills */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-800">My Tasks</h2>
            <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-600">
              {filteredTodos.length}
            </span>
          </div>

          {/* Filter Pills: All, Today, Starred */}
          <div className="flex items-center p-0.5 rounded-lg bg-slate-100 text-xs font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setFilter("All")}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                filter === "All"
                  ? "bg-white text-slate-900 shadow-2xs font-semibold"
                  : "hover:text-slate-900"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter("Today")}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                filter === "Today"
                  ? "bg-white text-slate-900 shadow-2xs font-semibold"
                  : "hover:text-slate-900"
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setFilter("Starred")}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                filter === "Starred"
                  ? "bg-white text-slate-900 shadow-2xs font-semibold"
                  : "hover:text-slate-900"
              }`}
            >
              Starred
            </button>
          </div>
        </div>

        {/* Inline Add Task Form */}
        <form
          onSubmit={handleCreateTodo}
          className="flex flex-col gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-slate-400 shrink-0" />
            <Input
              ref={inputRef}
              type="text"
              placeholder="Add a task..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="h-8 border-none bg-transparent shadow-none px-0 text-sm focus-visible:ring-0 placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={() => setNewStarred(!newStarred)}
              title={newStarred ? "Starred" : "Star task"}
              className={`p-1 rounded hover:bg-slate-200/60 transition-colors ${
                newStarred ? "text-amber-500" : "text-slate-400"
              }`}
            >
              <Star
                className={`w-4 h-4 ${newStarred ? "fill-amber-400" : ""}`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
            <div className="flex items-center gap-2">
              {/* Category Selector */}
              <Select
                value={newCategory}
                onValueChange={(val) => setNewCategory(val as TodoCategoryType)}
              >
                <SelectTrigger className="h-7 text-xs border-slate-200 bg-white px-2 py-0">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat} className="text-xs">
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Due Date Picker Input */}
              <div className="relative">
                <Input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="h-7 text-xs px-2 py-0 w-32 border-slate-200 bg-white"
                />
              </div>
            </div>

            <Button
              type="submit"
              size="sm"
              disabled={!newTitle.trim() || createTodoMutation.isPending}
              className="h-7 px-2.5 text-xs bg-nova-600 hover:bg-nova-700 text-white font-medium rounded-md shadow-2xs"
            >
              Add
            </Button>
          </div>
        </form>
      </div>

      {/* Task List */}
      <div className="flex flex-col gap-1.5 flex-1 overflow-y-auto max-h-[520px] pr-1">
        {filteredTodos.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center text-slate-400 gap-1.5">
            <Check className="w-8 h-8 stroke-1 text-slate-300" />
            <p className="text-sm font-medium text-slate-500">No active tasks</p>
            <p className="text-xs">Stay organized by adding your daily tasks here.</p>
          </div>
        ) : (
          filteredTodos.map((todo) => {
            const overdue = isOverdue(todo.dueDate);
            const dueLabel = formatDueDate(todo.dueDate);

            return (
              <div
                key={todo._id}
                className="group flex items-start gap-2.5 p-2.5 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-200/60 transition-all duration-150"
              >
                {/* Circular Check-off Button */}
                <button
                  type="button"
                  onClick={() =>
                    updateTodoMutation.mutate({
                      id: todo._id,
                      data: { completed: true },
                    })
                  }
                  className="mt-0.5 w-4 h-4 rounded-full border border-slate-300 hover:border-nova-600 hover:bg-nova-50 flex items-center justify-center transition-colors shrink-0 group-hover:border-slate-400 cursor-pointer"
                  title="Mark as completed"
                >
                  <Check className="w-2.5 h-2.5 text-nova-600 opacity-0 group-hover:opacity-60 transition-opacity" />
                </button>

                {/* Task Details */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-800 font-medium leading-snug break-words">
                    {todo.title}
                  </p>
                  {todo.details && (
                    <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                      {todo.details}
                    </p>
                  )}

                  <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                    {/* Category Pill */}
                    <span className="px-1.5 py-0.5 text-[11px] font-medium rounded bg-slate-100 text-slate-600">
                      {todo.category}
                    </span>

                    {/* Due Date Pill */}
                    {dueLabel && (
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded border ${
                          overdue
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : isToday(todo.dueDate)
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-slate-50 text-slate-600 border-slate-200"
                        }`}
                      >
                        <Calendar className="w-3 h-3" />
                        {dueLabel}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right Actions: Star & Delete */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      updateTodoMutation.mutate({
                        id: todo._id,
                        data: { starred: !todo.starred },
                      })
                    }
                    title={todo.starred ? "Unstar" : "Star"}
                    className={`p-1 rounded hover:bg-slate-200/60 transition-colors cursor-pointer ${
                      todo.starred
                        ? "text-amber-500 opacity-100"
                        : "text-slate-400 opacity-0 group-hover:opacity-100"
                    }`}
                  >
                    <Star
                      className={`w-4 h-4 ${
                        todo.starred ? "fill-amber-400 text-amber-500" : ""
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteTodoMutation.mutate(todo._id)}
                    title="Delete task"
                    className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Collapsible Completed Section */}
      {completedTodos.length > 0 && (
        <div className="border-t border-slate-200/80 pt-3">
          <button
            type="button"
            onClick={() => setIsCompletedOpen(!isCompletedOpen)}
            className="flex items-center justify-between w-full text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer py-1"
          >
            <div className="flex items-center gap-1.5">
              {isCompletedOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <span>Completed ({filteredCompletedTodos.length})</span>
            </div>
          </button>

          {isCompletedOpen && (
            <div className="flex flex-col gap-1 mt-2 max-h-48 overflow-y-auto pr-1">
              {filteredCompletedTodos.map((todo) => (
                <div
                  key={todo._id}
                  className="group flex items-center justify-between gap-2 p-1.5 rounded hover:bg-slate-50 text-xs text-slate-500"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateTodoMutation.mutate({
                          id: todo._id,
                          data: { completed: false },
                        })
                      }
                      title="Mark as uncompleted"
                      className="w-4 h-4 rounded-full bg-nova-600 text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Check className="w-2.5 h-2.5" />
                    </button>
                    <span className="line-through truncate">{todo.title}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => deleteTodoMutation.mutate(todo._id)}
                    title="Delete permanently"
                    className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 opacity-0 group-hover:opacity-100 transition-all cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

PersonalTodosColumn.displayName = "PersonalTodosColumn";
