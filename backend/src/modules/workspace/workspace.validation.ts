import { z } from "zod";
import mongoose from "mongoose";

const objectIdSchema = (label: string) =>
  z.string().trim().refine((val) => mongoose.isValidObjectId(val), `Invalid ${label}`);

export const nameSchema = z
  .string()
  .trim()
  .min(1, { message: "Name is required" })
  .max(255);

export const descriptionSchema = z.string().trim().optional();

export const workspaceIdSchema = objectIdSchema("Workspace ID");

export const changeRoleSchema = z.object({
  roleId: objectIdSchema("Role ID"),
  memberId: objectIdSchema("Member ID"),
});

export const createWorkspaceSchema = z.object({
  name: nameSchema,
  description: descriptionSchema,
});

export const updateWorkspaceSchema = z.object({
  name: nameSchema,
  description: descriptionSchema,
});
