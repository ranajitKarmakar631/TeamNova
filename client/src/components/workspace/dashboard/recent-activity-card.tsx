import { formatDistanceToNowStrict } from "date-fns";
import { NotificationItemType } from "@/features/notification/types/notification.types";
import { TaskType } from "@/features/task/types/task.types";

interface RecentActivityCardProps {
  notifications: NotificationItemType[];
  recentTasks: TaskType[];
  isLoading?: boolean;
}

interface ActivityDisplayItem {
  id: string;
  actor: string;
  text: string;
  createdAt: string;
}

function formatCompactAgo(isoDate: string): string {
  const raw = formatDistanceToNowStrict(new Date(isoDate));
  return (
    raw
      .replace(" seconds", "s")
      .replace(" second", "s")
      .replace(" minutes", "m")
      .replace(" minute", "m")
      .replace(" hours", "h")
      .replace(" hour", "h")
      .replace(" days", "d")
      .replace(" day", "d") + " ago"
  );
}

export function RecentActivityCard({
  notifications,
  recentTasks,
  isLoading,
}: RecentActivityCardProps) {
  const items: ActivityDisplayItem[] =
    notifications.length > 0
      ? notifications.slice(0, 4).map((n) => ({
          id: n._id,
          actor: n.sender?.name || "Team",
          text: n.message || n.title,
          createdAt: n.createdAt,
        }))
      : recentTasks.slice(0, 4).map((t) => {
          const assignee = Array.isArray(t.assignedTo)
            ? t.assignedTo[0]
            : t.assignedTo;
          const verb =
            t.status === "DONE"
              ? "completed"
              : t.status === "IN_REVIEW"
              ? "moved to In Review"
              : t.status === "IN_PROGRESS"
              ? "started"
              : "updated";
          return {
            id: t._id,
            actor: assignee?.name || "Workspace member",
            text: `${verb} "${t.title}"`,
            createdAt: t.updatedAt || t.createdAt || new Date().toISOString(),
          };
        });

  return (
    <div className="rounded-xl border bg-card p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="text-base font-semibold tracking-tight text-foreground">
          Recent team activity
        </h3>
        <p className="text-xs text-muted-foreground">
          Latest updates across your workspace
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-11 rounded-lg bg-muted/50 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          No recent activity yet.
        </div>
      ) : (
        <div className="divide-y divide-border/60">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1"
            >
              <p className="text-xs sm:text-sm text-muted-foreground leading-snug">
                <span className="font-semibold text-foreground">
                  {item.actor}
                </span>{" "}
                {item.text}
              </p>
              <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums pt-0.5">
                {formatCompactAgo(item.createdAt)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
