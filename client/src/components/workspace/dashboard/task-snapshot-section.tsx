import { useMemo } from "react";
import { format, isSameDay, subDays } from "date-fns";
import { TaskType } from "@/features/task/types/task.types";
import { TaskStatusEnum } from "@/constant";

interface TaskSnapshotSectionProps {
  tasks: TaskType[];
  isLoading?: boolean;
}

const DONUT_COLORS = {
  completed: "#0d7a4a",
  inProgress: "#0284c7",
  todo: "#475569",
  overdue: "#be123c",
};

export function TaskSnapshotSection({ tasks, isLoading }: TaskSnapshotSectionProps) {
  const distribution = useMemo(() => {
    const now = new Date();
    let completed = 0;
    let inProgress = 0;
    let todo = 0;
    let overdue = 0;

    for (const t of tasks) {
      if (t.status === TaskStatusEnum.DONE) {
        completed++;
        continue;
      }
      if (t.dueDate && new Date(t.dueDate) < now) {
        overdue++;
        continue;
      }
      if (
        t.status === TaskStatusEnum.IN_PROGRESS ||
        t.status === TaskStatusEnum.IN_REVIEW
      ) {
        inProgress++;
      } else {
        todo++;
      }
    }

    const total = tasks.length;
    return { completed, inProgress, todo, overdue, total };
  }, [tasks]);

  const weeklyActivity = useMemo(() => {
    const today = new Date();
    const days = Array.from({ length: 7 }, (_, i) => subDays(today, 6 - i));

    return days.map((day) => {
      let created = 0;
      let completed = 0;
      for (const t of tasks) {
        if (t.createdAt && isSameDay(new Date(t.createdAt), day)) {
          created++;
        }
        if (
          t.status === TaskStatusEnum.DONE &&
          t.updatedAt &&
          isSameDay(new Date(t.updatedAt), day)
        ) {
          completed++;
        }
      }
      return {
        label: format(day, "EEE"),
        created,
        completed,
      };
    });
  }, [tasks]);

  const maxWeeklyValue = useMemo(() => {
    const peak = Math.max(
      1,
      ...weeklyActivity.flatMap((d) => [d.created, d.completed])
    );
    return Math.ceil(peak / 2) * 2;
  }, [weeklyActivity]);

  // SVG Donut calculations
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const segments = [
    { key: "completed", value: distribution.completed, color: DONUT_COLORS.completed },
    { key: "inProgress", value: distribution.inProgress, color: DONUT_COLORS.inProgress },
    { key: "todo", value: distribution.todo, color: DONUT_COLORS.todo },
    { key: "overdue", value: distribution.overdue, color: DONUT_COLORS.overdue },
  ];

  let cumulativeOffset = 0;

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold tracking-tight text-foreground">
          Task snapshot
        </h3>
        <p className="text-xs text-muted-foreground">
          Secondary overview of task progress and 7-day activity
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Task progress distribution */}
        <div className="lg:col-span-5 rounded-xl border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div>
            <h4 className="text-sm font-semibold text-foreground">
              Task progress distribution
            </h4>
            <p className="text-xs text-muted-foreground mt-0.5">
              Completed, in progress, todo, and overdue
            </p>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  className="text-muted/40"
                  strokeWidth="16"
                />
                {!isLoading &&
                  distribution.total > 0 &&
                  segments.map((seg) => {
                    if (seg.value === 0) return null;
                    const dashLength =
                      (seg.value / distribution.total) * circumference;
                    const dashOffset = -cumulativeOffset;
                    cumulativeOffset += dashLength;
                    return (
                      <circle
                        key={seg.key}
                        cx="70"
                        cy="70"
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="16"
                        strokeDasharray={`${dashLength} ${circumference}`}
                        strokeDashoffset={dashOffset}
                        strokeLinecap="butt"
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold tracking-tight text-foreground">
                  {distribution.total}
                </span>
                <span className="text-[11px] text-muted-foreground">Tasks</span>
              </div>
            </div>

            <div className="w-full space-y-2.5 text-sm">
              {[
                { label: "Completed", value: distribution.completed, color: DONUT_COLORS.completed },
                { label: "In Progress", value: distribution.inProgress, color: DONUT_COLORS.inProgress },
                { label: "Todo", value: distribution.todo, color: DONUT_COLORS.todo },
                { label: "Overdue", value: distribution.overdue, color: DONUT_COLORS.overdue },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-xs sm:text-sm">{item.label}</span>
                  </div>
                  <span className="font-semibold text-foreground tabular-nums text-xs sm:text-sm">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Weekly task activity */}
        <div className="lg:col-span-7 rounded-xl border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-foreground">
                Weekly task activity
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Tasks created vs completed over the last 7 days
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: DONUT_COLORS.inProgress }}
                />
                <span>Created</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: DONUT_COLORS.completed }}
                />
                <span>Completed</span>
              </div>
            </div>
          </div>

          <div className="mt-6">
            <div className="flex items-end gap-3 h-44">
              {/* Y-Axis ticks */}
              <div className="flex flex-col justify-between h-36 pb-1 text-[11px] text-muted-foreground tabular-nums select-none pr-1">
                <span>{maxWeeklyValue}</span>
                <span>{Math.round(maxWeeklyValue / 2)}</span>
                <span>0</span>
              </div>

              {/* Bars */}
              <div className="flex-1 grid grid-cols-7 gap-2 sm:gap-4 items-end h-44 relative">
                {/* Horizontal gridlines */}
                <div className="pointer-events-none absolute inset-x-0 top-2 bottom-7 flex flex-col justify-between">
                  <div className="border-b border-dashed border-border/60 w-full" />
                  <div className="border-b border-dashed border-border/60 w-full" />
                  <div className="border-b border-border/70 w-full" />
                </div>

                {weeklyActivity.map((day) => {
                  const createdHeight = Math.round(
                    (day.created / maxWeeklyValue) * 100
                  );
                  const completedHeight = Math.round(
                    (day.completed / maxWeeklyValue) * 100
                  );

                  return (
                    <div
                      key={day.label}
                      className="flex flex-col items-center justify-end h-full z-10"
                    >
                      <div className="flex items-end justify-center gap-1 h-36 w-full pb-1">
                        <div
                          title={`Created: ${day.created}`}
                          className="w-2.5 sm:w-3.5 rounded-t-md transition-all duration-300"
                          style={{
                            height: `${Math.max(createdHeight, day.created > 0 ? 8 : 2)}%`,
                            backgroundColor: DONUT_COLORS.inProgress,
                            opacity: day.created > 0 ? 1 : 0.2,
                          }}
                        />
                        <div
                          title={`Completed: ${day.completed}`}
                          className="w-2.5 sm:w-3.5 rounded-t-md transition-all duration-300"
                          style={{
                            height: `${Math.max(completedHeight, day.completed > 0 ? 8 : 2)}%`,
                            backgroundColor: DONUT_COLORS.completed,
                            opacity: day.completed > 0 ? 1 : 0.2,
                          }}
                        />
                      </div>
                      <span className="text-[11px] text-muted-foreground mt-1">
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
