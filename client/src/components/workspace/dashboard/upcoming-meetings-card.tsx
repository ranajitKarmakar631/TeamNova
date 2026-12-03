import { Link } from "react-router-dom";
import { format, isToday, isTomorrow } from "date-fns";
import { Video } from "lucide-react";
import { IMeeting } from "@/features/meeting/types/meeting.types";

interface UpcomingMeetingsCardProps {
  workspaceId: string;
  meetings: IMeeting[];
  isLoading?: boolean;
}

function formatMeetingDateLabel(isoDate: string): string {
  const date = new Date(isoDate);
  const timeStr = format(date, "h:mm a");
  if (isToday(date)) return `Today · ${timeStr}`;
  if (isTomorrow(date)) return `Tomorrow · ${timeStr}`;
  return `${format(date, "EEE, MMM d")} · ${timeStr}`;
}

export function UpcomingMeetingsCard({
  workspaceId,
  meetings,
  isLoading,
}: UpcomingMeetingsCardProps) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-foreground">
            Upcoming meetings
          </h3>
          <p className="text-xs text-muted-foreground">
            Scheduled over the next 7 days
          </p>
        </div>
        <Link
          to={`/workspace/${workspaceId}/meetings`}
          className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
        >
          Calendar
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-14 rounded-xl bg-muted/50 animate-pulse" />
          ))}
        </div>
      ) : meetings.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          No meetings scheduled in the next 7 days.
        </div>
      ) : (
        <div className="space-y-2.5">
          {meetings.slice(0, 4).map((meeting) => {
            const contextLabel =
              meeting.projectId?.name ||
              meeting.teamIds?.[0]?.name ||
              "Workspace";

            return (
              <Link
                key={meeting._id}
                to={`/workspace/${workspaceId}/meetings`}
                className="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 hover:bg-muted/60 px-3.5 py-3 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {meeting.title}
                  </p>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    {formatMeetingDateLabel(meeting.startAt)} · {contextLabel}
                  </p>
                </div>
                <Video className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
