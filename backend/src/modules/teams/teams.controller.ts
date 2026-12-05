import { Request, Response } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { TeamService } from "./teams.service";
import TeamModel from "./teams.model";
import { asyncHandler } from "../../common/middlewares/asyncHandler.middleware";
import { HTTPSTATUS } from "../../config/http.config";
import { getMemberRoleInWorkspace } from "../member/member.service";
import { roleGuard } from "../../common/utils/roleGuard";
import { Permissions, AssociationScope } from "../../common/enums/association.enum";
import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "../../common/utils/appError";
import { getAvailableScopeMembersService } from "../association/association.service";

const objectIdStringSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.isValidObjectId(val), {
    message: "Invalid identifier format",
  });

const teamStatusSchema = z.enum(["ACTIVE", "ARCHIVED", "INACTIVE"]);

const teamMemberInputSchema = z.object({
  userId: objectIdStringSchema.optional(),
  memberId: objectIdStringSchema.optional(),
  role: z.enum(["HEAD", "LEAD", "MEMBER"]).optional(),
});

const createTeamBodySchema = z.object({
  name: z.string().trim().min(1, "Team name is required").max(120),
  description: z.string().trim().max(1000).optional(),
  status: teamStatusSchema.optional(),
  members: z.array(teamMemberInputSchema).optional(),
});

const updateTeamBodySchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  status: teamStatusSchema.optional(),
});

export class TeamController {
  private teamService: TeamService;

  constructor() {
    this.teamService = new TeamService();
  }

  handleCreate = asyncHandler(async (req: Request, res: Response) => {
    const rawWorkspaceId = (req.params.workspaceId ||
      req.body.workspaceId) as string;
    if (!rawWorkspaceId) {
      throw new BadRequestException("Workspace ID is required");
    }
    const workspaceId = objectIdStringSchema.parse(rawWorkspaceId);

    const userId = req.user?._id;
    if (!userId) {
      throw new UnauthorizedException("Unauthorized");
    }

    const { role } = await getMemberRoleInWorkspace(
      userId.toString(),
      workspaceId
    );
    roleGuard(role, [Permissions.TEAM_CREATE]);

    const rawProjectId = (req.body.projectId ||
      req.params.projectId ||
      req.query.projectId) as string;
    if (!rawProjectId) {
      throw new BadRequestException(
        "Project ID is required. Teams cannot be created independently."
      );
    }
    const projectId = objectIdStringSchema.parse(rawProjectId);

    const { name, description, status, members } = createTeamBodySchema.parse(
      req.body
    );

    const team = await this.teamService.createTeam(
      name,
      workspaceId,
      userId.toString(),
      projectId,
      description,
      status,
      members
    );

    return res.status(HTTPSTATUS.CREATED).json({
      message: "Team created successfully",
      team,
    });
  });

  handleGetAllTeamsInWorkspace = asyncHandler(
    async (req: Request, res: Response) => {
      const rawWorkspaceId = (req.params.workspaceId ||
        req.query.workspaceId) as string;
      if (!rawWorkspaceId) {
        throw new BadRequestException("Workspace ID is required");
      }
      const workspaceId = objectIdStringSchema.parse(rawWorkspaceId);

      const userId = req.user?._id;
      if (!userId) {
        throw new UnauthorizedException("Unauthorized");
      }

      const { role } = await getMemberRoleInWorkspace(
        userId.toString(),
        workspaceId
      );
      roleGuard(role, [Permissions.TEAM_READ]);

      const parsedQuery = z
        .object({
          projectId: z
            .string()
            .trim()
            .refine((val) => val === "" || mongoose.isValidObjectId(val), "Invalid project ID")
            .optional(),
          keyword: z.string().trim().max(200).optional(),
          status: z.string().trim().max(100).optional(),
          onlyMyTeams: z.string().trim().optional(),
          view: z.string().trim().optional(),
          pageSize: z.coerce.number().int().min(1).max(100).optional(),
          pageNumber: z.coerce.number().int().min(1).optional(),
        })
        .parse(req.query);

      const rawProjectId =
        parsedQuery.projectId ||
        (req.params.projectId ? String(req.params.projectId) : undefined);
      if (rawProjectId && !mongoose.isValidObjectId(rawProjectId)) {
        throw new BadRequestException("Invalid project ID");
      }

      const filters = {
        keyword: parsedQuery.keyword || undefined,
        status: parsedQuery.status
          ? parsedQuery.status.split(",").filter(Boolean)
          : undefined,
        onlyMyTeams:
          parsedQuery.onlyMyTeams === "true" || parsedQuery.view === "MY",
        userId: userId.toString(),
        projectId: rawProjectId,
        userRole: role,
      };

      const pagination = {
        pageSize: parsedQuery.pageSize ?? 10,
        pageNumber: parsedQuery.pageNumber ?? 1,
      };

      const result = await this.teamService.getAllTeams(
        workspaceId,
        filters,
        pagination
      );

      return res.status(HTTPSTATUS.OK).json({
        message: "Teams fetched successfully",
        ...result,
      });
    }
  );

  handleDetails = asyncHandler(async (req: Request, res: Response) => {
    const teamId = objectIdStringSchema.parse(
      (req.params.teamId || req.params.id) as string
    );
    let workspaceId = (req.params.workspaceId || req.query.workspaceId) as
      | string
      | undefined;

    const userId = req.user?._id;
    if (!userId) {
      throw new UnauthorizedException("Unauthorized");
    }

    if (!workspaceId) {
      const existing = await TeamModel.findById(teamId).select("workspaceId");
      if (!existing) {
        throw new NotFoundException("Team not found");
      }
      workspaceId = existing.workspaceId.toString();
    } else {
      workspaceId = objectIdStringSchema.parse(workspaceId);
    }

    const { role } = await getMemberRoleInWorkspace(
      userId.toString(),
      workspaceId
    );
    roleGuard(role, [Permissions.TEAM_READ]);

    const team = await this.teamService.getTeam(
      teamId,
      workspaceId,
      userId.toString(),
      role
    );

    return res.status(HTTPSTATUS.OK).json({
      message: "Team fetched successfully",
      team,
    });
  });

  handleUpdate = asyncHandler(async (req: Request, res: Response) => {
    const teamId = objectIdStringSchema.parse(
      (req.params.teamId || req.params.id) as string
    );
    let workspaceId = (req.params.workspaceId || req.body.workspaceId) as
      | string
      | undefined;
    const userId = req.user?._id;
    if (!userId) {
      throw new UnauthorizedException("Unauthorized");
    }

    if (!workspaceId) {
      const existing = await TeamModel.findById(teamId).select("workspaceId");
      if (!existing) {
        throw new NotFoundException("Team not found");
      }
      workspaceId = existing.workspaceId.toString();
    } else {
      workspaceId = objectIdStringSchema.parse(workspaceId);
    }

    const { role } = await getMemberRoleInWorkspace(
      userId.toString(),
      workspaceId
    );
    roleGuard(role, [Permissions.TEAM_UPDATE]);

    const { name, description, status } = updateTeamBodySchema.parse(req.body);
    const team = await this.teamService.updateTeam(teamId, workspaceId, {
      name,
      description: description ?? undefined,
      status,
    });

    return res.status(HTTPSTATUS.OK).json({
      message: "Team updated successfully",
      team,
    });
  });

  handleDelete = asyncHandler(async (req: Request, res: Response) => {
    const teamId = objectIdStringSchema.parse(
      (req.params.teamId || req.params.id) as string
    );
    let workspaceId = (req.params.workspaceId || req.query.workspaceId) as
      | string
      | undefined;
    const userId = req.user?._id;
    if (!userId) {
      throw new UnauthorizedException("Unauthorized");
    }

    if (!workspaceId) {
      const existing = await TeamModel.findById(teamId).select("workspaceId");
      if (!existing) {
        throw new NotFoundException("Team not found");
      }
      workspaceId = existing.workspaceId.toString();
    } else {
      workspaceId = objectIdStringSchema.parse(workspaceId);
    }

    const { role } = await getMemberRoleInWorkspace(
      userId.toString(),
      workspaceId
    );
    roleGuard(role, [Permissions.TEAM_DELETE]);

    const team = await this.teamService.deleteTeam(teamId, workspaceId);

    return res.status(HTTPSTATUS.OK).json({
      message: "Team deleted successfully",
      team,
    });
  });

  handleGetAvailableMembers = asyncHandler(
    async (req: Request, res: Response) => {
      const currentUserId = req.user?._id?.toString();
      if (!currentUserId) {
        throw new UnauthorizedException("Unauthorized");
      }

      const teamId = objectIdStringSchema.parse(
        (req.params.teamId || req.params.id) as string
      );
      const workspaceId = objectIdStringSchema.parse(
        req.params.workspaceId as string
      );
      const search = req.query.search as string | undefined;

      const result = await getAvailableScopeMembersService(
        currentUserId,
        workspaceId,
        AssociationScope.TEAM,
        teamId,
        search
      );

      return res.status(HTTPSTATUS.OK).json({
        message: "Available team members retrieved successfully",
        ...result,
      });
    }
  );
}
