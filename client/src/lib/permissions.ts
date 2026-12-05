import {
  AssociationRolePermissions,
  AssociationRoleType,
  PermissionType,
  WorkspaceRolePermissions,
} from "@/constant";
import { AssociationType } from "@/features/association";
import { UserType } from "@/features/auth";
import {
  WorkspaceType,
  WorkspaceWithMembersType,
} from "@/features/workspace";

export type PermissionScope =
  | { teamId?: string; projectId?: string }
  | AssociationRoleType;

export const calculateWorkspacePermissions = (
  user?: UserType | null,
  workspace?: WorkspaceWithMembersType | WorkspaceType | null
): PermissionType[] => {
  if (!user || !workspace) return [];
  const members = (workspace as WorkspaceWithMembersType)?.members;
  if (!members || !Array.isArray(members)) return [];

  const member = members.find((m) => {
    const memberUid =
      typeof m.userId === "object" && m.userId !== null
        ? (m.userId as any)._id
        : m.userId;
    return String(memberUid) === String(user._id);
  });

  if (member) {
    if (member.role?.permissions && member.role.permissions.length > 0) {
      return [...member.role.permissions];
    }
    const roleName = (member.role?.name || "").toString().trim().toUpperCase();
    const permissions =
      (WorkspaceRolePermissions as any)[roleName] ||
      (WorkspaceRolePermissions as any)[member.role?.name] ||
      (roleName === "MEMBER" ? WorkspaceRolePermissions.EMPLOYEE : []) ||
      [];
    return [...permissions];
  }

  return [];
};

export const checkHasPermission = (
  permissions: readonly PermissionType[] | PermissionType[],
  associations: AssociationType[],
  permission: PermissionType,
  scope?: PermissionScope
): boolean => {
  // 1. Check workspace level permissions
  if (permissions.includes(permission)) {
    return true;
  }

  // 2. Direct association role check (e.g., HEAD, LEAD, MEMBER)
  if (typeof scope === "string") {
    const rolePermissions = AssociationRolePermissions[scope] || [];
    return rolePermissions.includes(permission);
  }

  // 3. Scoped check by teamId or projectId
  if (scope && typeof scope === "object") {
    const targetId = scope.teamId || scope.projectId;
    if (targetId) {
      const userAssoc = associations.find(
        (a) => a.scopeId === targetId && a.status === "ACTIVE"
      );
      if (userAssoc && userAssoc.role) {
        const rolePermissions = AssociationRolePermissions[userAssoc.role] || [];
        return rolePermissions.includes(permission);
      }
    }
  }

  return false;
};
