import { AllRoleType, PermissionType, WorkspaceRoles } from "../enums/association.enum";
import { UnauthorizedException } from "./appError";
import { RolePermissions } from "./role-permission";

export const roleGuard = (
  role: AllRoleType | string,
  requiredPermissions: PermissionType[]
) => {
  const normalizedRole = role ? role.toString().trim().toUpperCase() : "";
  const permissions =
    (RolePermissions as any)[normalizedRole] ||
    (RolePermissions as any)[role] ||
    (normalizedRole === "MEMBER" ? RolePermissions[WorkspaceRoles.EMPLOYEE] : []) ||
    [];
  const hasPermission = requiredPermissions.every((permission) =>
    permissions.includes(permission)
  );
  if (!hasPermission) {
    throw new UnauthorizedException(
      "You do not have the necessary permissions to perform this action"
    );
  }
};
