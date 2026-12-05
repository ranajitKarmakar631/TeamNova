import { PermissionType } from "@/constant";
import { UserType } from "@/features/auth";
import { WorkspaceWithMembersType } from "@/features/workspace";
import { calculateWorkspacePermissions } from "@/redux/features/auth/authSlice";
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

