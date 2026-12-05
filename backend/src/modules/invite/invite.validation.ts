import { z } from "zod";
import mongoose from "mongoose";
import { WorkspaceRoles } from "../../common/enums/association.enum";

const objectIdSchema = (label: string) =>
  z.string().trim().refine((val) => mongoose.isValidObjectId(val), `Invalid ${label}`);

export const createLinkInviteSchema = z.object({
  workspaceId: objectIdSchema("Workspace ID"),
  role: z
    .enum([
      WorkspaceRoles.ADMIN,
      WorkspaceRoles.MANAGER,
      WorkspaceRoles.EMPLOYEE,
    ])
    .default(WorkspaceRoles.EMPLOYEE),
  maxUses: z.coerce.number().int().min(1).optional().nullable(),
  expiresInDays: z.coerce.number().int().min(1).max(3650).default(7),
});

export const createEmailInviteSchema = z.object({
  workspaceId: objectIdSchema("Workspace ID"),
  email: z.string().trim().email("Invalid email address"),
  role: z
    .enum([
      WorkspaceRoles.ADMIN,
      WorkspaceRoles.MANAGER,
      WorkspaceRoles.EMPLOYEE,
    ])
    .default(WorkspaceRoles.EMPLOYEE),
  expiresInDays: z.coerce.number().int().min(1).max(3650).default(7),
});

export const createBulkEmailInviteSchema = z.object({
  workspaceId: objectIdSchema("Workspace ID"),
  emails: z
    .array(z.string().trim().email("Invalid email address"))
    .min(1, "At least one email is required")
    .max(100, "Maximum 100 emails allowed per bulk request"),
  role: z
    .enum([
      WorkspaceRoles.ADMIN,
      WorkspaceRoles.MANAGER,
      WorkspaceRoles.EMPLOYEE,
    ])
    .default(WorkspaceRoles.EMPLOYEE),
  expiresInDays: z.coerce.number().int().min(1).max(3650).default(7),
});

export const acceptInviteSchema = z.object({
  token: z.string().min(1, "Invitation token is required"),
});

export const tokenParamSchema = z.object({
  token: z.string().min(1, "Invitation token is required"),
});

export const workspaceIdParamSchema = z.object({
  workspaceId: objectIdSchema("Workspace ID"),
});

export const revokeInviteParamSchema = z.object({
  workspaceId: objectIdSchema("Workspace ID"),
  invitationId: objectIdSchema("Invitation ID"),
});

export type CreateLinkInviteInput = z.infer<typeof createLinkInviteSchema>;
export type CreateEmailInviteInput = z.infer<typeof createEmailInviteSchema>;
export type CreateBulkEmailInviteInput = z.infer<typeof createBulkEmailInviteSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
