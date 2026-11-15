import { Link } from "react-router-dom";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import AllMembers from "@/components/workspace/member/all-members";
import WorkspaceHeader from "@/components/workspace/common/workspace-header";
import useWorkspaceId from "@/hooks/use-workspace-id";
import { useAuthContext } from "@/context/auth-provider";
import { Permissions } from "@/constant";

export default function Members() {
  const workspaceId = useWorkspaceId();
  const { hasPermission } = useAuthContext();
  const canInviteMember = hasPermission(Permissions.INVITE_MEMBER);

  return (
    <div className="w-full h-auto pt-2">
      <WorkspaceHeader />
      <Separator className="my-4 " />
      <main>
        <div className="w-full max-w-3xl mx-auto pt-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg leading-[30px] font-semibold mb-1">
                Workspace members
              </h2>
              <p className="text-sm text-muted-foreground">
                Workspace members can view and join all Workspace project, tasks
                and create new task in the Workspace.
              </p>
            </div>
            {canInviteMember && (
              <Button asChild size="sm" className="gap-1.5 shrink-0">
                <Link to={`/workspace/${workspaceId}/send-invite`}>
                  <UserPlus className="w-4 h-4" />
                  <span>Invite Member</span>
                </Link>
              </Button>
            )}
          </div>
          <Separator className="my-4" />

          <AllMembers />
        </div>
      </main>
    </div>
  );
}
