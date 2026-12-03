import React, {
  useState,
  forwardRef,
  useImperativeHandle,
  useRef,
} from "react";
import {
  AlertCircle,
  Bell,
  Check,
  Clock,
  Flag,
  Plus,
  Repeat,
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
  PersonalReminder,
  ReminderRecurrenceType,
} from "../types/personal.types";
import {
  useCreateReminderMutation,
  useDeleteReminderMutation,
  useDismissReminderMutation,
} from "../hooks/use-personal";

interface PersonalRemindersColumnProps {
  reminders: PersonalReminder[];
  searchQuery: string;
}

export interface PersonalRemindersColumnRef {
  openAddForm: () => void;
}

const RECURRENCE_OPTIONS: ReminderRecurrenceType[] = [
  "One-time",
  "Daily",
  "Weekly",
  "Monthly",
];

export const PersonalRemindersColumn = forwardRef<
  PersonalRemindersColumnRef,
  PersonalRemindersColumnProps
>(({ reminders, searchQuery }, ref) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [remindAt, setRemindAt] = useState("");
  const [recurrence, setRecurrence] = useState<ReminderRecurrenceType>("One-time");
  const [category, setCategory] = useState("Personal");
  const [important, setImportant] = useState(false);

  const titleInputRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    openAddForm: () => {
      setIsFormOpen(true);
      setTimeout(() => titleInputRef.current?.focus(), 50);
    },
  }));

  const createReminderMutation = useCreateReminderMutation();
  const dismissReminderMutation = useDismissReminderMutation();
  const deleteReminderMutation = useDeleteReminderMutation();

  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !remindAt) return;

    createReminderMutation.mutate({
      title: title.trim(),
      remindAt: new Date(remindAt).toISOString(),
      recurrence,
      category: category.trim() || "Personal",
      important,
    });

    setTitle("");
    setRemindAt("");
    setRecurrence("One-time");
    setImportant(false);
    setIsFormOpen(false);
  };

  const now = new Date();

  // Helper date functions
  const isSameDay = (d1: Date, d2: Date) => {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  };

  const formatReminderTime = (dateStr: string) => {
    const d = new Date(dateStr);
    const timeStr = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).format(d);

    if (isSameDay(d, now)) {
      return `Today, ${timeStr}`;
    }

    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (isSameDay(d, tomorrow)) {
      return `Tomorrow, ${timeStr}`;
    }

    return `${new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
    }).format(d)}, ${timeStr}`;
  };

  // Filter reminders
  const filtered = reminders.filter((r) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchTitle = r.title.toLowerCase().includes(q);
      const matchCat = r.category.toLowerCase().includes(q);
      if (!matchTitle && !matchCat) return false;
    }
    return !r.dismissed;
  });

  // Group into Overdue, Today, and Upcoming
  const overdue: PersonalReminder[] = [];
  const today: PersonalReminder[] = [];
  const upcoming: PersonalReminder[] = [];

  filtered.forEach((r) => {
    const rDate = new Date(r.remindAt);
    if (rDate.getTime() < now.getTime()) {
      overdue.push(r);
    } else if (isSameDay(rDate, now)) {
      today.push(r);
    } else {
      upcoming.push(r);
    }
  });

  return (
    <div className="flex flex-col bg-white rounded-xl border border-slate-200/80 shadow-2xs p-4 gap-4 h-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-slate-800">Reminders</h2>
          <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-600">
            {filtered.length}
          </span>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setIsFormOpen(!isFormOpen);
            if (!isFormOpen) {
              setTimeout(() => titleInputRef.current?.focus(), 50);
            }
          }}
          className="h-7 px-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border-slate-200 gap-1"
        >
          <Plus className="w-3.5 h-3.5 text-amber-500" />
          <span>Add</span>
        </Button>
      </div>

      {/* Inline + Add Reminder Form */}
      {isFormOpen && (
        <form
          onSubmit={handleCreateReminder}
          className="flex flex-col gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200/80 shadow-2xs animate-in fade-in duration-150"
        >
          <Input
            ref={titleInputRef}
            type="text"
            placeholder="Reminder title..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-8 text-xs bg-white border-slate-200"
          />

          <div className="flex items-center gap-2">
            <Input
              type="datetime-local"
              value={remindAt}
              onChange={(e) => setRemindAt(e.target.value)}
              className="h-8 text-xs bg-white border-slate-200 flex-1"
            />

            <Select
              value={recurrence}
              onValueChange={(val) =>
                setRecurrence(val as ReminderRecurrenceType)
              }
            >
              <SelectTrigger className="h-8 text-xs border-slate-200 bg-white w-28">
                <SelectValue placeholder="Recurrence" />
              </SelectTrigger>
              <SelectContent>
                {RECURRENCE_OPTIONS.map((rec) => (
                  <SelectItem key={rec} value={rec} className="text-xs">
                    {rec}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
            <div className="flex items-center gap-2">
              <Input
                type="text"
                placeholder="Category (e.g. Personal)"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-7 text-xs bg-white border-slate-200 w-28"
              />

              <button
                type="button"
                onClick={() => setImportant(!important)}
                title={important ? "Marked Important" : "Mark Important"}
                className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                  important
                    ? "bg-rose-50 border-rose-200 text-rose-600"
                    : "bg-white border-slate-200 text-slate-400 hover:text-slate-700"
                }`}
              >
                <Flag className={`w-3.5 h-3.5 ${important ? "fill-rose-500" : ""}`} />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsFormOpen(false)}
                className="h-7 px-2 text-xs text-slate-600"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!title.trim() || !remindAt}
                className="h-7 px-3 text-xs bg-nova-600 hover:bg-nova-700 text-white font-medium rounded-md shadow-2xs"
              >
                Save
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Reminders List (Overdue, Today, Upcoming) */}
      <div className="flex flex-col gap-3 flex-1 overflow-y-auto max-h-[520px] pr-1">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center text-slate-400 gap-1.5">
            <Bell className="w-8 h-8 stroke-1 text-slate-300" />
            <p className="text-sm font-medium text-slate-500">No active reminders</p>
            <p className="text-xs">Schedule smart reminders with custom recurrences.</p>
          </div>
        ) : (
          <>
            {/* OVERDUE */}
            {overdue.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 flex items-center gap-1 px-1">
                  <AlertCircle className="w-3 h-3" />
                  Overdue ({overdue.length})
                </span>
                {overdue.map((r) => renderReminderCard(r, true))}
              </div>
            )}

            {/* TODAY */}
            {today.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 flex items-center gap-1 px-1">
                  <Clock className="w-3 h-3" />
                  Today ({today.length})
                </span>
                {today.map((r) => renderReminderCard(r))}
              </div>
            )}

            {/* UPCOMING */}
            {upcoming.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 px-1">
                  Upcoming ({upcoming.length})
                </span>
                {upcoming.map((r) => renderReminderCard(r))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  function renderReminderCard(reminder: PersonalReminder, isOverdueItem: boolean = false) {
    return (
      <div
        key={reminder._id}
        className={`group flex items-start justify-between gap-2 p-2.5 rounded-lg border transition-all duration-150 shadow-2xs hover:shadow-xs ${
          isOverdueItem
            ? "bg-rose-50/50 border-rose-200/80"
            : reminder.important
            ? "bg-amber-50/30 border-amber-200/80"
            : "bg-white hover:bg-slate-50/80 border-slate-200/70"
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {/* Dismiss / Complete Check Button */}
          <button
            type="button"
            onClick={() => dismissReminderMutation.mutate(reminder._id)}
            title={
              reminder.recurrence !== "One-time"
                ? `Dismiss & advance next ${reminder.recurrence.toLowerCase()} occurrence`
                : "Dismiss reminder"
            }
            className="mt-0.5 w-4 h-4 rounded-full border border-slate-300 hover:border-emerald-600 hover:bg-emerald-50 flex items-center justify-center transition-colors shrink-0 group-hover:border-slate-400 cursor-pointer"
          >
            <Check className="w-2.5 h-2.5 text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-800 break-words line-clamp-1">
                {reminder.title}
              </span>
              {reminder.important && (
                <span className="p-0.5 rounded text-rose-500" title="Important">
                  <Flag className="w-3 h-3 fill-rose-500" />
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              {/* Date & Time */}
              <span
                className={`text-[11px] font-medium flex items-center gap-1 ${
                  isOverdueItem ? "text-rose-600 font-semibold" : "text-slate-500"
                }`}
              >
                <Clock className="w-3 h-3" />
                {formatReminderTime(reminder.remindAt)}
              </span>

              {/* Recurrence Badge */}
              {reminder.recurrence !== "One-time" && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-nova-50 text-nova-700 border border-nova-100">
                  <Repeat className="w-2.5 h-2.5" />
                  {reminder.recurrence}
                </span>
              )}

              {/* Category Pill */}
              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">
                {reminder.category}
              </span>
            </div>
          </div>
        </div>

        {/* Delete Reminder */}
        <button
          type="button"
          onClick={() => deleteReminderMutation.mutate(reminder._id)}
          title="Delete reminder"
          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    );
  }
});

PersonalRemindersColumn.displayName = "PersonalRemindersColumn";
