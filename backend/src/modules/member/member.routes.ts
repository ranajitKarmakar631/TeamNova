import { Router } from "express";
import { joinWorkspaceController } from "./member.controller";
import { getWorkspaceMembersController } from "../workspace/workspace.controller";

const memberRoutes = Router();

memberRoutes.post("/join/:inviteCode", joinWorkspaceController);
memberRoutes.post("/workspace/:inviteCode/join", joinWorkspaceController);
memberRoutes.get("/:workspaceId", getWorkspaceMembersController);
memberRoutes.get("/workspace/:workspaceId", getWorkspaceMembersController);

export default memberRoutes;
