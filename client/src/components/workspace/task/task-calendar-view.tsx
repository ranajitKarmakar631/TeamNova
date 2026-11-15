import React, { useMemo, useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
} from "lucide-react";
import { TaskPriorityEnum, TaskStatusEnum } from "@/constant";
import { TaskType } from "@/features/task";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface TaskCalendarViewProps {
  tasks: TaskType[];
  isLoading?: boolean;
  onTaskClick: (task: TaskType) => void;
}

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const STATUS_DOT_STYLES: Record<string, string> = {
  [TaskStatusEnum.BACKLOG]: "bg-slate-400",
  [TaskStatusEnum.TODO]: "bg-blue-500",
  [TaskStatusEnum.IN_PROGRESS]: "bg-amber-500",
  [TaskStatusEnum.IN_REVIEW]: "bg-purple-500",
  [TaskStatusEnum.DONE]: "bg-emerald-500",
};

const PRIORITY_BADGE_STYLES: Record<string, string> = {
  [TaskPriorityEnum.HIGH]:
    "border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100/80 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300",
  [TaskPriorityEnum.MEDIUM]:
    "border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100/80 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300",
  [TaskPriorityEnum.LOW]:
    "border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-slate-100 dark:border-border dark:bg-muted/40 dark:text-slate-300",
};

/** Monthly calendar grid plotting workspace or project tasks by due date. */
export const TaskCalendarView: React.FC<TaskCalendarViewProps> = ({
  tasks,
  isLoading,
  onTaskClick,
}) => {
  const [currentMonth, setCurrentMonth] = useState(() => new Date());

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [currentMonth]);

  const { tasksByDay, unscheduledTasks } = useMemo(() => {
    const map = new Map<string, TaskType[]>();
    const unscheduled: TaskType[] = [];

    for (const task of tasks) {
      if (!task.dueDate) {
        unscheduled.push(task);
        continue;
      }
      const due = new Date(task.dueDate);
      if (Number.isNaN(due.getTime())) {
        unscheduled.push(task);
        continue;
      }
      const key = format(due, "yyyy-MM-dd");
      const existing = map.get(key) || [];
      existing.push(task);
      map.set(key, existing);
    }

    return { tasksByDay: map, unscheduledTasks: unscheduled };
  }, [tasks]);

  if (isLoading && tasks.length === 0) {
    return (
      <div className="rounded-2xl border border-border/60 bg-card p-6 text-center text-sm text-muted-foreground">
        Loading task schedule...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border/60 bg-card shadow-xs overflow-hidden">
        {/* Calendar Header Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border/60 bg-muted/20">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">
              {format(currentMonth, "MMMM yyyy")}
            </h3>
            <Badge variant="secondary" className="text-[11px] font-medium">
              {tasks.length - unscheduledTasks.length} scheduled
            </Badge>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs"
              onClick={() => setCurrentMonth(new Date())}
            >
              Today
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label="Previous month"
              onClick={() => setCurrentMonth((prev) => subMonths(prev, 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label="Next month"
              onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Weekday Header */}
        <div className="grid grid-cols-7 border-b border-border/60 bg-muted/10">
          {WEEKDAY_LABELS.map((day) => (
            <div
              key={day}
              className="px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground border-r last:border-r-0 border-border/40"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Month Grid */}
        <div className="grid grid-cols-7">
          {calendarDays.map((day) => {
            const key = format(day, "yyyy-MM-dd");
            const dayTasks = tasksByDay.get(key) || [];
            const inMonth = isSameMonth(day, currentMonth);
            const today = isToday(day);
            const isSelectedMonthFirst =
              day.getDate() === 1 && isSameDay(day, startOfMonth(currentMonth));

            return (
              <div
                key={key}
                className={cn(
                  "min-h-[112px] p-2 border-r border-b last:border-r-0 border-border/40 flex flex-col gap-1 transition-colors",
                  inMonth ? "bg-background" : "bg-muted/20 text-muted-foreground/60",
                  today && "bg-primary/5"
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "inline-flex items-center justify-center text-xs font-medium rounded-full h-6 px-1.5",
                      today
                        ? "bg-primary text-primary-foreground font-semibold"
                        : inMonth
                        ? "text-foreground"
                        : "text-muted-foreground"
                    )}
                  >
                    {isSelectedMonthFirst ? format(day, "MMM d") : format(day, "d")}
                  </span>
                  {dayTasks.length > 0 && (
                    <span className="text-[10px] font-medium text-muted-foreground">
                      {dayTasks.length}
                    </span>
                  )}
                </div>

                <div className="space-y-1 overflow-y-auto max-h-[84px] pr-0.5">
                  {dayTasks.slice(0, 3).map((task) => {
                    const dotClass =
                      STATUS_DOT_STYLES[task.status] || "bg-slate-400";
                    const pillClass =
                      PRIORITY_BADGE_STYLES[task.priority] ||
                      PRIORITY_BADGE_STYLES[TaskPriorityEnum.MEDIUM];
                    return (
                      <button
                        key={task._id}
                        type="button"
                        onClick={() => onTaskClick(task)}
                        title={`${task.taskCode}: ${task.title}`}
                        className={cn(
                          "w-full text-left px-1.5 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer truncate",
                          pillClass
                        )}
                      >
                        <span
                          className={cn("h-1.5 w-1.5 rounded-full shrink-0", dotClass)}
                        />
                        <span className="truncate">{task.title}</span>
                      </button>
                    );
                  })}
                  {dayTasks.length > 3 && (
                    <button
                      type="button"
                      onClick={() => onTaskClick(dayTasks[3])}
                      className="w-full text-left px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      +{dayTasks.length - 3} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Unscheduled Tasks Strip */}
      {unscheduledTasks.length > 0 && (
        <div className="rounded-xl border border-border/60 bg-card p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            <span>Unscheduled Tasks ({unscheduledTasks.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {unscheduledTasks.slice(0, 12).map((task) => (
              <button
                key={task._id}
                type="button"
                onClick={() => onTaskClick(task)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border/60 bg-muted/20 hover:bg-muted/40 text-xs font-medium text-foreground transition-colors cursor-pointer max-w-[240px]"
              >
                <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                  {task.taskCode}
                </span>
                <span className="truncate">{task.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TaskCalendarView;

