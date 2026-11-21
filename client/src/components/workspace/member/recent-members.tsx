import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useWorkspaceMembersQuery as useGetWorkspaceMembers } from "@/features/member";
import useWorkspaceId from "@/hooks/use-workspace-id";
import { getAvatarColor, getAvatarFallbackText } from "@/lib/helper";
import { format } from "date-fns";
import { AlertCircle, ChevronRight, Loader, RefreshCw, Users } from "lucide-react";
import MemberDetailDrawer from "./member-detail-drawer";

const RecentMembers = () => {
  const workspaceId = useWorkspaceId();
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const { data, isPending, isError, error, refetch } = useGetWorkspaceMembers(workspaceId);

  const members = data?.members || [];

  if (isPending) {
    return (
      <div className="flex flex-col items-center justify-center py-10">
        <Loader className="w-7 h-7 animate-spin text-muted-foreground" />
        <p className="text-xs text-muted-foreground mt-2">Loading recent members...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="text-center py-8 px-4 rounded-xl border border-destructive/20 bg-destructive/5 space-y-2">
        <AlertCircle className="w-7 h-7 text-destructive mx-auto" />
        <p className="text-xs text-muted-foreground">
          {(error as any)?.response?.data?.message || (error as any)?.message || "Failed to load recent members"}
        </p>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5 text-xs h-7">
          <RefreshCw className="w-3 h-3" />
          <span>Retry</span>
        </Button>
      </div>
    );
  }

  if (members.length === 0) {
    return (
      <div className="text-center py-10 px-4 rounded-xl border border-dashed bg-muted/20 space-y-2">
        <Users className="w-8 h-8 text-muted-foreground/40 mx-auto" />
        <p className="text-xs text-muted-foreground">No recent members found in this workspace.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col pt-2">
      <ul role="list" className="space-y-3">
        {members.map((member, index) => {
          const userObj =
            typeof member?.userId === "object" && member.userId !== null
              ? member.userId
              : null;
          const name = userObj?.name || "Unknown Member";
          const initials = getAvatarFallbackText(name);
          const avatarColor = getAvatarColor(name);
          const roleName =
            (typeof member?.role === "object" && member.role !== null
              ? member.role.name
              : member?.role) || "Member";
          const profilePicture = userObj?.profilePicture || "";

          let joinedDateStr: string | null = null;
          if (member?.joinedAt) {
            try {
              joinedDateStr = format(new Date(member.joinedAt), "PPP");
            } catch {
              joinedDateStr = null;
            }
          }

          const memberId =
            (member as any)?._id || userObj?._id || null;

          return (
            <li
              key={member?._id || index}
              role="listitem"
              onClick={() => setSelectedMemberId(memberId)}
              className="flex items-center gap-4 p-3 rounded-lg border border-gray-200 hover:bg-gray-50 dark:border-border dark:hover:bg-muted/40 transition-colors cursor-pointer group"
            >
              {/* Avatar */}
              <div className="flex-shrink-0">
                <Avatar className="h-9 w-9 sm:flex">
                  <AvatarImage
                    src={profilePicture}
                    alt={name}
                  />
                  <AvatarFallback className={avatarColor}>
                    {initials}
                  </AvatarFallback>
                </Avatar>
              </div>

              {/* Member Details */}
              <div className="flex flex-col min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-900 dark:text-foreground group-hover:text-primary transition-colors truncate">
                  {name}
                </p>
                <p className="text-xs text-gray-500 capitalize">{String(roleName).toLowerCase()}</p>
              </div>

              {/* Joined Date */}
              {joinedDateStr && (
                <div className="text-sm text-gray-500 text-right shrink-0">
                  <p className="text-xs text-muted-foreground">Joined</p>
                  <p className="text-xs">{joinedDateStr}</p>
                </div>
              )}

              <ChevronRight className="w-4 h-4 text-muted-foreground/60 group-hover:text-foreground shrink-0" />
            </li>
          );
        })}
      </ul>

      <MemberDetailDrawer
        workspaceId={workspaceId}
        memberId={selectedMemberId}
        open={Boolean(selectedMemberId)}
        onOpenChange={(open) => {
          if (!open) setSelectedMemberId(null);
        }}
      />
    </div>
  );
};

export default RecentMembers;
