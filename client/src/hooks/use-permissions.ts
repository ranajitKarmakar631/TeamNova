import { PermissionType } from "@/constant";
import { UserType } from "@/features/auth";
import { WorkspaceWithMembersType } from "@/features/workspace";
import { calculateWorkspacePermissions } from "@/lib/permissions";
import { useMemo } from "react";

const usePermissions = (
  user: UserType | undefined,
  workspace: WorkspaceWithMembersType | undefined
): readonly PermissionType[] => {
  return useMemo(() => {
    return calculateWorkspacePermissions(user, workspace);
  }, [user, workspace]);
};

export default usePermissions;

