import { Link } from "react-router-dom";
import { format } from "date-fns";
import { Check, Loader2 } from "lucide-react";
import { TaskType } from "@/features/task/types/task.types";
import { useUpdateTaskMutation } from "@/features/task";
import { TaskStatusEnum } from "@/constant";
import { toast } from "@/hooks/use-toast";
import { useState } from "react";

interface PendingTasksCardProps {
  workspaceId: string;
  tasks: TaskType[];
  isLoading?: boolean;
}

export function PendingTasksCard({
  workspaceId,
  tasks,
  isLoading,
}: PendingTasksCardProps) {
  const { mutate: updateTask } = useUpdateTaskMutation();
  const [completingId, setCompletingId] = useState<string | null>(null);
  const now = new Date();

  const handleComplete = (task: TaskType) => {
    if (!task.project?._id || completingId) return;
    setCompletingId(task._id);
    updateTask(
      {
        taskId: task._id,
        workspaceId,
        projectId: task.project._id,
        data: { status: TaskStatusEnum.DONE },
      },
      {
        onSuccess: () => {
          toast({
            title: "Task completed",
            description: `"${task.title}" marked as Done.`,
          });
          setCompletingId(null);
        },
        onError: (err) => {
          toast({
            title: "Error",
            description: err.message || "Failed to update task",
            variant: "destructive",
          });
          setCompletingId(null);
        },
      }
    );
  };

  return (
    <div className="rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-foreground">
            My pending tasks
          </h3>
          <p className="text-xs text-muted-foreground">
            Prioritized queue assigned to you
          </p>
        </div>
        <Link
          to={`/workspace/${workspaceId}/tasks`}
          className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
        >
          View all
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-3 py-2">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-12 rounded-lg bg-muted/50 animate-pulse" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          You have no pending tasks assigned. Great job!
        </div>
      ) : (
        <div className="divide-y divide-border/60">
          {tasks.slice(0, 5).map((task) => {
            const isOverdue = Boolean(
              task.dueDate && new Date(task.dueDate) < now
            );
            const isCompleting = completingId === task._id;

            return (
              <div
                key={task._id}
                className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    disabled={isCompleting || !task.project?._id}
                    onClick={() => handleComplete(task)}
                    title="Mark as done"
                    className="mt-0.5 h-4 w-4 rounded-full border border-muted-foreground/40 hover:border-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isCompleting ? (
                      <Loader2 className="h-2.5 w-2.5 animate-spin text-emerald-600" />
                    ) : (
                      <Check className="h-2.5 w-2.5 text-transparent hover:text-emerald-600" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <Link
                      to={
                        task.project?._id
                          ? `/workspace/${workspaceId}/project/${task.project._id}`
                          : `/workspace/${workspaceId}/tasks`
                      }
                      className="text-sm font-medium text-foreground hover:text-emerald-700 dark:hover:text-emerald-400 truncate block"
                    >
                      {task.title}
                    </Link>
                    <p className="text-xs text-muted-foreground truncate">
                      {task.project?.name || "Workspace Task"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isOverdue && (
                    <span className="inline-flex items-center rounded-full bg-rose-50 dark:bg-rose-950/50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-400 border border-rose-200/70 dark:border-rose-800/40">
                      Overdue
                    </span>
                  )}
                  {task.dueDate && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {format(new Date(task.dueDate), "MMM d, yyyy")}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
