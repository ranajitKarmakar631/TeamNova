import { Router } from "express";
import {
  getMemberDetailsController,
  joinWorkspaceController,
} from "./member.controller";
import { getWorkspaceMembersController } from "../workspace/workspace.controller";

const memberRoutes = Router();

memberRoutes.post("/join/:inviteCode", joinWorkspaceController);
memberRoutes.post("/workspace/:inviteCode/join", joinWorkspaceController);
memberRoutes.get("/:workspaceId/member/:memberId/details", getMemberDetailsController);
memberRoutes.get("/:workspaceId/members/:memberId/details", getMemberDetailsController);
memberRoutes.get("/workspace/:workspaceId/member/:memberId/details", getMemberDetailsController);
memberRoutes.get("/workspace/:workspaceId/members/:memberId/details", getMemberDetailsController);
memberRoutes.get("/:workspaceId", getWorkspaceMembersController);
memberRoutes.get("/workspace/:workspaceId", getWorkspaceMembersController);

export default memberRoutes;
