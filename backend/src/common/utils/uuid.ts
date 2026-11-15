import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import TaskCounterModel from "../../modules/task/task-counter.model";
import { ClientSession } from "mongoose";

export function generateInviteCode() {
  return uuidv4().replace(/-/g, "").substring(0, 8);
}

/**
 * Generates an atomic workspace-scoped task code (`TSK-0001`, `TSK-0002`, ...)
 * backed by MongoDB `$inc` so concurrent creators never collide.
 */
export async function generateWorkspaceTaskCode(
  workspaceId: string,
  session?: ClientSession
): Promise<string> {
  const counter = await TaskCounterModel.findOneAndUpdate(
    { workspace: workspaceId },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, session }
  );
  return `TSK-${String(counter.seq).padStart(4, "0")}`;
}

/**
 * High-entropy fallback task code generator when synchronous generation is required.
 */
export function generateTaskCode() {
  return `TSK-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}
