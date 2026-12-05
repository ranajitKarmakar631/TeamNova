import mongoose from "mongoose";
import ProjectModel from "./project.model";
import TeamModel from "../teams/teams.model";
import { BadRequestException, NotFoundException, UnauthorizedException } from "../../common/utils/appError";
import { TaskStatusEnum } from "../task/task.enum";
import { TaskModel } from "../task";
import {
  AssociationRoles,
  AssociationRoleType,
  AssociationScope,
  WorkspaceRoles,
} from "../../common/enums/association.enum";
import AssociationModel, {
  AssociationStatus,
} from "../association/association.model";
import MemberModel from "../member/member.model";
import CommentModel from "../comment/comment.model";
import CommentReactionModel from "../comment/comment-reaction.model";
import {
  bulkUpsertScopeAssociations,
  resolveMember,
  resolveMembersBatch,
} from "../association/association.service";
import { getJsonCache, setJsonCache, deleteCache } from "../../redis/redis.service";
import { REDIS_KEYS, REDIS_TTL } from "../../redis/redis.keys";
import { escapeRegExp } from "../../common/utils/regex";
import { runInTransaction } from "../../common/utils/transaction";

/**
 * Loads a project scoped to `workspaceId` and enforces `EMPLOYEE` visibility
 * (project creator, direct project association, or assigned team association).
 */
export async function assertProjectReadAccess(
  workspaceId: string,
  projectId: string,
  userId?: string,
  userRole?: string
) {
  const project = await ProjectModel.findOne({
    _id: projectId,
    workspace: workspaceId,
  });

  if (!project) {
    throw new NotFoundException(
      "Project not found or does not belong to the specified workspace"
    );
  }

  if (userRole === WorkspaceRoles.EMPLOYEE && userId) {
    const creatorId =
      (project.createdBy as any)?._id?.toString() ??
      project.createdBy?.toString();
    if (creatorId === userId.toString()) {
      return project;
    }

    const member = await MemberModel.findOne({ workspaceId, userId }).select(
      "_id"
    );
    if (!member) {
      throw new UnauthorizedException("You do not have access to this project");
    }

    const directAssoc = await AssociationModel.exists({
      memberId: member._id,
      workspaceId,
      scopeType: AssociationScope.PROJECT,
      scopeId: project._id,
      status: AssociationStatus.ACTIVE,
    });

    if (!directAssoc) {
      const projectTeamIds: any[] = [];
      if (project.team) {
        projectTeamIds.push((project.team as any)?._id || project.team);
      }
      if (project.teams && Array.isArray(project.teams)) {
        project.teams.forEach((t: any) => projectTeamIds.push(t?._id || t));
      }

      const teamAssoc =
        projectTeamIds.length > 0
          ? await AssociationModel.exists({
              memberId: member._id,
              workspaceId,
              scopeType: AssociationScope.TEAM,
              scopeId: { $in: projectTeamIds },
              status: AssociationStatus.ACTIVE,
            })
          : null;

      if (!teamAssoc) {
        throw new UnauthorizedException(
          "You do not have access to this project"
        );
      }
    }
  }

  return project;
}

/**
 * Returns all project IDs in `workspaceId` that an EMPLOYEE `userId` can access
 * (projects they created, are directly associated with, or belong to via an active team).
 */
export async function getAccessibleProjectIdsForUser(
  workspaceId: string,
  userId: string
): Promise<mongoose.Types.ObjectId[]> {
  const member = await MemberModel.findOne({ workspaceId, userId })
    .select("_id")
    .lean();

  let directProjectIds: any[] = [];
  let memberTeamIds: any[] = [];
  if (member) {
    const assocs = await AssociationModel.find({
      workspaceId,
      memberId: member._id,
      scopeType: { $in: [AssociationScope.PROJECT, AssociationScope.TEAM] },
      status: AssociationStatus.ACTIVE,
    })
      .select("scopeType scopeId")
      .lean();

    directProjectIds = assocs
      .filter((a) => a.scopeType === AssociationScope.PROJECT)
      .map((a) => a.scopeId);
    memberTeamIds = assocs
      .filter((a) => a.scopeType === AssociationScope.TEAM)
      .map((a) => a.scopeId);
  }

  let teamProjectIds: any[] = [];
  if (memberTeamIds.length > 0) {
    const teamsWithProject = await TeamModel.find({
      _id: { $in: memberTeamIds },
      workspaceId,
      projectId: { $ne: null },
    })
      .select("projectId")
      .lean();
    teamProjectIds = teamsWithProject.map((t) => t.projectId).filter(Boolean);
  }

  const allProjectIds = [...directProjectIds, ...teamProjectIds];
  const accessibleProjects = await ProjectModel.find({
    workspace: workspaceId,
    $or: [
      { createdBy: userId },
      ...(allProjectIds.length > 0 ? [{ _id: { $in: allProjectIds } }] : []),
      ...(memberTeamIds.length > 0
        ? [{ team: { $in: memberTeamIds } }, { teams: { $in: memberTeamIds } }]
        : []),
    ],
  })
    .select("_id")
    .lean();

  return accessibleProjects.map((p: any) => p._id as mongoose.Types.ObjectId);
}

export const createProjectService = async (
  userId: string,
  workspaceId: string,
  body: {
    emoji?: string | null;
    name: string;
    description?: string | null;
    teamId?: string;
    teamIds?: string[];
    newTeam?: {
      name: string;
      description?: string;
      members?: Array<{
        memberId?: string;
        userId?: string;
        role?: AssociationRoleType;
      }>;
    };
    leadUserId?: string;
    members?: Array<{
      memberId?: string;
      userId?: string;
      role?: AssociationRoleType;
    }>;
  },
) => {
  const resolvedTeamIds: mongoose.Types.ObjectId[] = [];

  // 1. Handle Multiple Teams or Single Team Association
  if (body.newTeam && body.newTeam.name.trim()) {
    const existingTeam = await TeamModel.findOne({
      workspaceId,
      name: body.newTeam.name.trim(),
    });

    if (existingTeam) {
      throw new BadRequestException(
        "A team with this name already exists in this workspace. Assign the existing team instead."
      );
    }

    const teamDoc = await TeamModel.create({
        workspaceId,
        name: body.newTeam.name.trim(),
        description: body.newTeam.description?.trim() || null,
        createdBy: userId,
        status: "ACTIVE",
      });

      // Associate initial team members with their selected roles in bulk
      if (body.newTeam.members && Array.isArray(body.newTeam.members) && body.newTeam.members.length > 0) {
        const resolvedTeamMembers = await resolveMembersBatch(workspaceId, body.newTeam.members);
        await bulkUpsertScopeAssociations(
          workspaceId,
          AssociationScope.TEAM,
          teamDoc._id,
          resolvedTeamMembers
        );
      }
    resolvedTeamIds.push(teamDoc._id);
  }

  if (body.teamIds && Array.isArray(body.teamIds) && body.teamIds.length > 0) {
    const validTeams = await TeamModel.find({
      _id: { $in: body.teamIds.map((id) => new mongoose.Types.ObjectId(id)) },
      workspaceId,
    }).select("_id");
    validTeams.forEach((t) => {
      if (!resolvedTeamIds.some((id) => id.equals(t._id))) {
        resolvedTeamIds.push(t._id);
      }
    });
  } else if (body.teamId) {
    const existingTeam = await TeamModel.findOne({
      _id: body.teamId,
      workspaceId,
    });
    if (!existingTeam) {
      throw new NotFoundException("Selected team does not exist in this workspace");
    }
    if (!resolvedTeamIds.some((id) => id.equals(existingTeam._id))) {
      resolvedTeamIds.push(existingTeam._id);
    }
  }

  // 2. Create the Project
  const project = new ProjectModel({
    ...(body.emoji && { emoji: body.emoji }),
    name: body.name,
    description: body.description,
    workspace: workspaceId,
    team: resolvedTeamIds[0] || null,
    teams: resolvedTeamIds,
    createdBy: userId,
  });

  await project.save();

  // If a new team was created during project creation, assign this project's ID to it
  if (resolvedTeamIds.length > 0 && body.newTeam && body.newTeam.name.trim()) {
    await TeamModel.findByIdAndUpdate(resolvedTeamIds[0], {
      $set: { projectId: project._id },
    });
  }

  // 3. Associate the designated Project Lead ONLY IF explicitly provided
  // (Do not default to userId / creator - the creator will not be associated unless they join themselves)
  let leadMemberDoc: any = null;
  if (body.leadUserId) {
    const leadMember = await MemberModel.findOne({
      userId: body.leadUserId,
      workspaceId,
    });

    if (leadMember) {
      leadMemberDoc = leadMember;
      await AssociationModel.findOneAndUpdate(
        {
          memberId: leadMember._id,
          workspaceId,
          scopeType: AssociationScope.PROJECT,
          scopeId: project._id,
        },
        {
          $setOnInsert: {
            memberId: leadMember._id,
            workspaceId,
            scopeType: AssociationScope.PROJECT,
            scopeId: project._id,
            role: AssociationRoles.HEAD,
            joinedAt: new Date(),
          },
          $set: {
            status: AssociationStatus.ACTIVE,
          },
        },
        { upsert: true, new: true }
      );
    }
  }

  // 4. Associate initial members in bulk if provided
  if (body.members && Array.isArray(body.members) && body.members.length > 0) {
    const resolvedProjectMembers = await resolveMembersBatch(workspaceId, body.members);
    const filteredProjectMembers = leadMemberDoc
      ? resolvedProjectMembers.filter(
          (r) => String(r.member._id) !== String((leadMemberDoc as any)._id)
        )
      : resolvedProjectMembers;
    await bulkUpsertScopeAssociations(
      workspaceId,
      AssociationScope.PROJECT,
      project._id as mongoose.Types.ObjectId,
      filteredProjectMembers
    );
  }

  const populatedProject = await ProjectModel.findById(project._id)
    .populate("team", "_id name slug description status")
    .populate("teams", "_id name slug description status")
    .populate("createdBy", "_id name profilePicture");

  return { project: populatedProject || project };
};

export const getProjectsInWorkspaceService = async (
  workspaceId: string,
  pageSize: number,
  pageNumber: number,
  keyword?: string,
  userId?: string,
  onlyMyProjects?: boolean,
  userRole?: string,
) => {
  const query: Record<string, any> = {
    workspace: workspaceId,
  };

  if (keyword && keyword.trim() !== "") {
    query.name = { $regex: escapeRegExp(keyword.trim()), $options: "i" };
  }

  // Requirement 1: workspace members (EMPLOYEE) can only view their assigned projects
  const shouldFilterMyProjects =
    onlyMyProjects || userRole === WorkspaceRoles.EMPLOYEE;

  if (shouldFilterMyProjects && userId) {
    const member = await MemberModel.findOne({
      workspaceId,
      userId,
    });

    if (member) {
      const assocs = await AssociationModel.find({
        workspaceId,
        memberId: member._id,
        scopeType: { $in: [AssociationScope.PROJECT, AssociationScope.TEAM] },
        status: AssociationStatus.ACTIVE,
      })
        .select("scopeType scopeId")
        .lean();

      const projectIds = assocs
        .filter((a) => a.scopeType === AssociationScope.PROJECT)
        .map((a) => a.scopeId);
      const teamIds = assocs
        .filter((a) => a.scopeType === AssociationScope.TEAM)
        .map((a) => a.scopeId);

      // Also find projects that own any of those teamIds
      const teamsWithProject =
        teamIds.length > 0
          ? await TeamModel.find({
              _id: { $in: teamIds },
              workspaceId,
              projectId: { $ne: null },
            })
              .select("projectId")
              .lean()
          : [];
      const teamProjectIds = teamsWithProject
        .map((t) => t.projectId)
        .filter(Boolean);

      query.$or = [
        { _id: { $in: [...projectIds, ...teamProjectIds] } },
        { teams: { $in: teamIds } },
        { team: { $in: teamIds } },
        { createdBy: userId },
      ];
    } else {
      query.createdBy = userId;
    }
  }

  const totalCount = await ProjectModel.countDocuments(query);

  const skip = (pageNumber - 1) * pageSize;

  const projects = await ProjectModel.find(query)
    .skip(skip)
    .limit(pageSize)
    .populate("team", "_id name slug description status")
    .populate("teams", "_id name slug description status")
    .populate("createdBy", "_id name profilePicture")
    .sort({ createdAt: -1 });

  const totalPages = Math.ceil(totalCount / pageSize);

  return { projects, totalCount, totalPages, skip };
};

export const getProjectByIdAndWorkspaceIdService = async (
  workspaceId: string,
  projectId: string,
  userId?: string,
  userRole?: string,
) => {
  await assertProjectReadAccess(workspaceId, projectId, userId, userRole);

  const project = await ProjectModel.findOne({
    _id: projectId,
    workspace: workspaceId,
  })
    .populate("team", "_id name slug description status")
    .populate("teams", "_id name slug description status")
    .populate("createdBy", "_id name profilePicture");

  if (!project) {
    throw new NotFoundException(
      "Project not found or does not belong to the specified workspace",
    );
  }

  return { project };
};

export const getProjectsByTeamService = async (
  workspaceId: string,
  teamId: string,
  pageSize: number = 10,
  pageNumber: number = 1,
  userId?: string,
  userRole?: string
) => {
  const query: Record<string, any> = {
    workspace: workspaceId,
    $or: [{ team: teamId }, { teams: teamId }],
  };

  if (userRole === WorkspaceRoles.EMPLOYEE && userId) {
    const member = await MemberModel.findOne({ workspaceId, userId }).select(
      "_id"
    );
    if (!member) {
      return { projects: [], totalCount: 0, totalPages: 0, skip: 0 };
    }

    const assocs = await AssociationModel.find({
      workspaceId,
      memberId: member._id,
      status: AssociationStatus.ACTIVE,
      $or: [
        { scopeType: AssociationScope.PROJECT },
        { scopeType: AssociationScope.TEAM, scopeId: teamId },
      ],
    })
      .select("scopeType scopeId")
      .lean();

    const directProjectIds = assocs
      .filter((a) => a.scopeType === AssociationScope.PROJECT)
      .map((a) => a.scopeId);
    const hasTeamAccess = assocs.some(
      (a) => a.scopeType === AssociationScope.TEAM
    );

    query.$and = [
      {
        $or: [
          { createdBy: userId },
          { _id: { $in: directProjectIds } },
          ...(hasTeamAccess ? [{ _id: { $exists: true } }] : []),
        ],
      },
    ];
  }

  const totalCount = await ProjectModel.countDocuments(query);
  const skip = (pageNumber - 1) * pageSize;

  const projects = await ProjectModel.find(query)
    .skip(skip)
    .limit(pageSize)
    .populate("team", "_id name slug description status")
    .populate("teams", "_id name slug description status")
    .populate("createdBy", "_id name profilePicture")
    .sort({ createdAt: -1 });

  const totalPages = Math.ceil(totalCount / pageSize);

  return { projects, totalCount, totalPages, skip };
};


export const getProjectAnalyticsService = async (
  workspaceId: string,
  projectId: string,
  userId?: string,
  userRole?: string
) => {
  await assertProjectReadAccess(workspaceId, projectId, userId, userRole);

  const cacheKey = REDIS_KEYS.PROJECT_ANALYTICS(workspaceId, projectId);
  const cached = await getJsonCache<{ analytics: any }>(cacheKey);
  if (cached) {
    return cached;
  }

  const currentDate = new Date();

  const taskAnalytics = await TaskModel.aggregate([
    {
      $match: {
        project: new mongoose.Types.ObjectId(projectId),
      },
    },
    {
      $facet: {
        totalTasks: [{ $count: "count" }],
        overdueTasks: [
          {
            $match: {
              dueDate: { $lt: currentDate },
              status: {
                $ne: TaskStatusEnum.DONE,
              },
            },
          },
          {
            $count: "count",
          },
        ],
        completedTasks: [
          {
            $match: {
              status: TaskStatusEnum.DONE,
            },
          },
          { $count: "count" },
        ],
      },
    },
  ]);

  const _analytics = taskAnalytics[0];

  const analytics = {
    totalTasks: _analytics.totalTasks[0]?.count || 0,
    overdueTasks: _analytics.overdueTasks[0]?.count || 0,
    completedTasks: _analytics.completedTasks[0]?.count || 0,
  };

  const result = {
    analytics,
  };

  await setJsonCache(cacheKey, result, REDIS_TTL.ANALYTICS);

  return result;
};

export const updateProjectService = async (
  workspaceId: string,
  projectId: string,
  body: {
    emoji?: string | null;
    name?: string;
    description?: string | null;
    teamId?: string;
    teamIds?: string[];
  },
) => {
  const { name, emoji, description, teamId, teamIds } = body;

  const project = await ProjectModel.findOne({
    _id: projectId,
    workspace: workspaceId,
  });

  if (!project) {
    throw new NotFoundException(
      "Project not found or does not belong to the specified workspace",
    );
  }

  if (emoji !== undefined) project.emoji = emoji || "📊";
  if (name !== undefined) project.name = name;
  if (description !== undefined) project.description = description ? description.trim() : null;

  if (teamIds !== undefined && Array.isArray(teamIds)) {
    const validTeams = await TeamModel.find({
      _id: { $in: teamIds.map((id) => new mongoose.Types.ObjectId(id)) },
      workspaceId,
    }).select("_id");
    project.teams = validTeams.map((t) => t._id);
    if (project.teams.length > 0) {
      if (!project.team || !project.teams.some((t) => t.equals(project.team))) {
        project.team = project.teams[0];
      }
    } else {
      project.team = null;
    }
  } else if (teamId !== undefined) {
    if (teamId) {
      const validTeam = await TeamModel.findOne({ _id: teamId, workspaceId });
      if (validTeam) {
        project.team = validTeam._id;
        if (!project.teams) project.teams = [];
        if (!project.teams.some((t) => t.equals(validTeam._id))) {
          project.teams.push(validTeam._id);
        }
      }
    } else {
      project.team = null;
    }
  }

  await project.save();

  await deleteCache(
    REDIS_KEYS.PROJECT_OVERVIEW(workspaceId, projectId),
    REDIS_KEYS.PROJECT_ANALYTICS(workspaceId, projectId)
  );

  return { project };
};

export const assignTeamsToProjectService = async (
  workspaceId: string,
  projectId: string,
  teamIds: string[],
) => {
  const project = await ProjectModel.findOne({
    _id: projectId,
    workspace: workspaceId,
  });

  if (!project) {
    throw new NotFoundException(
      "Project not found or does not belong to this workspace",
    );
  }

  const validTeams = await TeamModel.find({
    _id: { $in: teamIds.map((id) => new mongoose.Types.ObjectId(id)) },
    workspaceId,
  }).select("_id");

  if (validTeams.length === 0) {
    throw new BadRequestException("No valid teams found in this workspace");
  }

  const existingTeamIdStrs = new Set<string>();
  if (project.team) existingTeamIdStrs.add(project.team.toString());
  if (project.teams && Array.isArray(project.teams)) {
    project.teams.forEach((t) => existingTeamIdStrs.add(t.toString()));
  }

  validTeams.forEach((t) => {
    existingTeamIdStrs.add(t._id.toString());
  });

  const updatedTeamObjectIds = Array.from(existingTeamIdStrs).map(
    (id) => new mongoose.Types.ObjectId(id),
  );

  project.teams = updatedTeamObjectIds;
  if (!project.team && updatedTeamObjectIds.length > 0) {
    project.team = updatedTeamObjectIds[0];
  }

  await project.save();

  await deleteCache(
    REDIS_KEYS.PROJECT_OVERVIEW(workspaceId, projectId),
    REDIS_KEYS.PROJECT_ANALYTICS(workspaceId, projectId)
  );

  return { project };
};

export const removeTeamFromProjectService = async (
  workspaceId: string,
  projectId: string,
  teamId: string,
) => {
  const project = await ProjectModel.findOne({
    _id: projectId,
    workspace: workspaceId,
  });

  if (!project) {
    throw new NotFoundException(
      "Project not found or does not belong to this workspace",
    );
  }

  const teamObjId = new mongoose.Types.ObjectId(teamId);

  // Remove from project.teams
  if (project.teams && Array.isArray(project.teams)) {
    project.teams = project.teams.filter((t) => !t.equals(teamObjId));
  }

  // If project.team was this team, reassign to remaining team or set null
  if (project.team && project.team.equals(teamObjId)) {
    project.team = project.teams && project.teams.length > 0 ? project.teams[0] : null;
  }

  await project.save();

  await deleteCache(
    REDIS_KEYS.PROJECT_OVERVIEW(workspaceId, projectId),
    REDIS_KEYS.PROJECT_ANALYTICS(workspaceId, projectId)
  );

  return { project };
};

export const deleteProjectService = async (
  workspaceId: string,
  projectId: string,
) => {
  const project = await ProjectModel.findOne({
    _id: projectId,
    workspace: workspaceId,
  });

  if (!project) {
    throw new NotFoundException(
      "Project not found or does not belong to the specified workspace",
    );
  }

  await runInTransaction(async (session) => {
    const opts = session ? { session } : undefined;
    await project.deleteOne(opts);

    const projectTaskIds = await TaskModel.find(
      { project: project._id },
      "_id",
      opts
    ).lean();

    await TaskModel.deleteMany({ project: project._id }, opts);

    if (projectTaskIds.length > 0) {
      await CommentReactionModel.deleteMany(
        {
          workspaceId: project.workspace,
          taskId: { $in: projectTaskIds.map((t) => t._id) },
        },
        opts
      );
    }

    await CommentModel.deleteMany({ project: project._id }, opts);

    await AssociationModel.deleteMany(
      {
        scopeType: AssociationScope.PROJECT,
        scopeId: project._id,
      },
      opts
    );
  });

  await deleteCache(
    REDIS_KEYS.PROJECT_OVERVIEW(workspaceId, projectId),
    REDIS_KEYS.PROJECT_ANALYTICS(workspaceId, projectId)
  );

  return project;
};

//********************************
// GET PROJECT OVERVIEW & KPIS
//********************************
export const getProjectOverviewService = async (
  workspaceId: string,
  projectId: string,
  userId?: string,
  userRole?: string,
) => {
  await assertProjectReadAccess(workspaceId, projectId, userId, userRole);

  const cacheKey = REDIS_KEYS.PROJECT_OVERVIEW(workspaceId, projectId);
  const cached = await getJsonCache<any>(cacheKey);
  if (cached) {
    return cached;
  }

  const project = await ProjectModel.findOne({
    _id: projectId,
    workspace: workspaceId,
  })
    .populate("team", "_id name slug description status")
    .populate("teams", "_id name slug description status")
    .populate("createdBy", "_id name profilePicture email");

  if (!project) {
    throw new NotFoundException(
      "Project not found or does not belong to this workspace",
    );
  }

  // 1. Find Project HEAD
  const headAssociation = await AssociationModel.findOne({
    workspaceId,
    scopeType: AssociationScope.PROJECT,
    scopeId: project._id,
    role: AssociationRoles.HEAD,
    status: AssociationStatus.ACTIVE,
  }).populate({
    path: "memberId",
    populate: [
      { path: "userId", select: "name email profilePicture" },
      { path: "role", select: "name" },
    ],
  });

  // 2. Task metrics aggregation
  const currentDate = new Date();
  const taskStats = await TaskModel.aggregate([
    {
      $match: {
        project: new mongoose.Types.ObjectId(projectId),
        workspace: new mongoose.Types.ObjectId(workspaceId),
      },
    },
    {
      $facet: {
        totalTasks: [{ $count: "count" }],
        completedTasks: [
          { $match: { status: TaskStatusEnum.DONE } },
          { $count: "count" },
        ],
        inProgressTasks: [
          { $match: { status: TaskStatusEnum.IN_PROGRESS } },
          { $count: "count" },
        ],
        todoTasks: [
          {
            $match: {
              status: { $in: [TaskStatusEnum.TODO, TaskStatusEnum.BACKLOG] },
            },
          },
          { $count: "count" },
        ],
        inReviewTasks: [
          { $match: { status: TaskStatusEnum.IN_REVIEW } },
          { $count: "count" },
        ],
        overdueTasks: [
          {
            $match: {
              status: { $ne: TaskStatusEnum.DONE },
              dueDate: { $ne: null, $lt: currentDate },
            },
          },
          { $count: "count" },
        ],
      },
    },
  ]);

  const raw = taskStats[0];
  const totalTasks = raw.totalTasks[0]?.count || 0;
  const completedTasks = raw.completedTasks[0]?.count || 0;
  const inProgressTasks = raw.inProgressTasks[0]?.count || 0;
  const todoTasks = raw.todoTasks[0]?.count || 0;
  const inReviewTasks = raw.inReviewTasks[0]?.count || 0;
  const overdueTasks = raw.overdueTasks[0]?.count || 0;
  const pendingTasks = totalTasks - completedTasks;
  const progressPercentage =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // 3. Determine assigned team count (all assigned teams to this project)
  const assignedTeamIds = new Set<string>();
  if (project.team) {
    assignedTeamIds.add(((project.team as any)._id || project.team).toString());
  }
  if ((project as any).teams && Array.isArray((project as any).teams)) {
    (project as any).teams.forEach((t: any) => {
      const id = t?._id ? t._id.toString() : t.toString();
      if (id) assignedTeamIds.add(id);
    });
  }
  const totalTeams = assignedTeamIds.size;

  // 4. Count unique project members (direct project members + members in assigned teams)
  const directProjectAssocs = await AssociationModel.find({
    workspaceId,
    scopeType: AssociationScope.PROJECT,
    scopeId: project._id,
    status: AssociationStatus.ACTIVE,
  }).select("memberId");

  const uniqueProjectMemberIds = new Set<string>();
  directProjectAssocs.forEach((a) => {
    if (a.memberId) uniqueProjectMemberIds.add(a.memberId.toString());
  });

  if (assignedTeamIds.size > 0) {
    const teamAssocs = await AssociationModel.find({
      workspaceId,
      scopeType: AssociationScope.TEAM,
      scopeId: {
        $in: Array.from(assignedTeamIds).map(
          (id) => new mongoose.Types.ObjectId(id)
        ),
      },
      status: AssociationStatus.ACTIVE,
    }).select("memberId");

    teamAssocs.forEach((ta) => {
      if (ta.memberId) uniqueProjectMemberIds.add(ta.memberId.toString());
    });
  }

  const totalMembers = uniqueProjectMemberIds.size;

  const headMember = headAssociation?.memberId as any;

  const result = {
    project,
    head: headMember
      ? {
          memberId: headMember._id,
          user: headMember.userId,
          workspaceRole: headMember.role?.name || "Member",
          role: headAssociation?.role || "HEAD",
        }
      : {
          user: project.createdBy,
          role: "HEAD",
        },
    kpis: {
      totalTasks,
      completedTasks,
      inProgressTasks,
      todoTasks,
      inReviewTasks,
      pendingTasks,
      overdueTasks,
      totalMembers,
      totalTeams,
      progressPercentage,
    },
  };

  await setJsonCache(cacheKey, result, REDIS_TTL.ANALYTICS);

  return result;
};

//********************************
// GET PROJECT TEAMS & TEAM KPIS
//********************************
export const getProjectTeamsService = async (
  workspaceId: string,
  projectId: string,
  filters?: any,
  userId?: string,
  userRole?: string,
) => {
  const project = await assertProjectReadAccess(
    workspaceId,
    projectId,
    userId,
    userRole
  );

  // 1. Collect all assigned team IDs for this project
  const assignedTeamIds = new Set<string>();
  if (project.team) {
    assignedTeamIds.add(project.team.toString());
  }
  if (project.teams && Array.isArray(project.teams)) {
    project.teams.forEach((t) => {
      const id = (t as any)?._id ? (t as any)._id.toString() : t.toString();
      if (id) assignedTeamIds.add(id);
    });
  }

  const teamsUnderProject = await TeamModel.find({
    workspaceId,
    projectId: project._id,
  }).select("_id");
  teamsUnderProject.forEach((t) => assignedTeamIds.add(t._id.toString()));

  if (assignedTeamIds.size === 0) {
    return { teams: [] };
  }

  const teamQuery: Record<string, any> = {
    _id: { $in: Array.from(assignedTeamIds).map((id) => new mongoose.Types.ObjectId(id)) },
    workspaceId,
  };
  if (filters?.status && filters.status.trim() !== "") {
    teamQuery.status = filters.status.trim();
  }
  if (filters?.search && filters.search.trim() !== "") {
    const safeSearch = escapeRegExp(filters.search.trim());
    teamQuery.$or = [
      { name: { $regex: safeSearch, $options: "i" } },
      { description: { $regex: safeSearch, $options: "i" } },
    ];
  }

  const teamDocs = await TeamModel.find(teamQuery).lean();

  if (!teamDocs || teamDocs.length === 0) {
    return { teams: [] };
  }

  const projectAssocs = await AssociationModel.find({
    workspaceId,
    scopeType: AssociationScope.PROJECT,
    scopeId: project._id,
    status: AssociationStatus.ACTIVE,
  }).select("memberId role");

  const projectMemberMap = new Map<string, AssociationRoleType>();
  projectAssocs.forEach((a) => {
    projectMemberMap.set(a.memberId.toString(), a.role);
  });

  // Batch fetch all team associations & project tasks once (eliminates O(T * M) queries)
  const [allTeamAssocs, projectTasks] = await Promise.all([
    AssociationModel.find({
      workspaceId,
      scopeType: AssociationScope.TEAM,
      scopeId: { $in: teamDocs.map((t) => t._id) },
      status: AssociationStatus.ACTIVE,
    }).populate({
      path: "memberId",
      populate: [
        { path: "userId", select: "name email profilePicture" },
        { path: "role", select: "name" },
      ],
    }),
    TaskModel.find({
      project: project._id,
      workspace: workspaceId,
    })
      .select("assignedTo status")
      .lean(),
  ]);

  const projectTotalTasks = projectTasks.length;

  const teamAssocsByTeamId = new Map<string, typeof allTeamAssocs>();
  for (const ta of allTeamAssocs) {
    const tid = ta.scopeId?.toString();
    if (!tid) continue;
    const list = teamAssocsByTeamId.get(tid) || [];
    list.push(ta);
    teamAssocsByTeamId.set(tid, list);
  }

  const userTaskCountMap = new Map<string, number>();
  for (const task of projectTasks) {
    const assignees = Array.isArray(task.assignedTo)
      ? task.assignedTo
      : task.assignedTo
      ? [task.assignedTo]
      : [];
    for (const a of assignees) {
      const uid = a?.toString();
      if (uid) {
        userTaskCountMap.set(uid, (userTaskCountMap.get(uid) || 0) + 1);
      }
    }
  }

  // 2. Build detailed stats for each team in memory
  const teamsWithStats = teamDocs.map((team) => {
    const teamAssocs = teamAssocsByTeamId.get(team._id.toString()) || [];

    const headAssoc = teamAssocs.find((a) => a.role === AssociationRoles.HEAD);
    const leadAssoc = teamAssocs.find((a) => a.role === AssociationRoles.LEAD);

    const headUser = (headAssoc?.memberId as any)?.userId;
    const leadUser = (leadAssoc?.memberId as any)?.userId;

    const teamUserIdSet = new Set<string>();
    const teamProjectMembers: any[] = [];

    teamAssocs.forEach((ta) => {
      const mem = ta.memberId as any;
      if (mem?.userId?._id) {
        const uid = mem.userId._id.toString();
        teamUserIdSet.add(uid);
        const isProjectMember = projectMemberMap.has(mem._id.toString());
        if (isProjectMember || assignedTeamIds.has(team._id.toString())) {
          teamProjectMembers.push({
            memberId: mem._id,
            user: mem.userId,
            workspaceRole: mem.role?.name || "Member",
            teamRole: ta.role,
            projectRole: projectMemberMap.get(mem._id.toString()) || null,
            taskCount: userTaskCountMap.get(uid) || 0,
          });
        }
      }
    });

    let teamTotalTasks = 0;
    let teamCompletedTasks = 0;
    for (const task of projectTasks) {
      const assignees = Array.isArray(task.assignedTo)
        ? task.assignedTo
        : task.assignedTo
        ? [task.assignedTo]
        : [];
      const touchesTeam = assignees.some((a) =>
        a ? teamUserIdSet.has(a.toString()) : false
      );
      if (touchesTeam) {
        teamTotalTasks += 1;
        if (task.status === TaskStatusEnum.DONE) {
          teamCompletedTasks += 1;
        }
      }
    }

    const teamPendingTasks = teamTotalTasks - teamCompletedTasks;
    const completionPercentage =
      teamTotalTasks > 0
        ? Math.round((teamCompletedTasks / teamTotalTasks) * 100)
        : 0;
    const workloadDistribution =
      projectTotalTasks > 0
        ? Math.round((teamTotalTasks / projectTotalTasks) * 100)
        : 0;

    return {
      _id: team._id,
      name: team.name,
      slug: team.slug,
      description: team.description,
      status: team.status,
      head: headUser
        ? {
            _id: headUser._id,
            name: headUser.name,
            email: headUser.email,
            profilePicture: headUser.profilePicture,
          }
        : null,
      lead: leadUser
        ? {
            _id: leadUser._id,
            name: leadUser.name,
            email: leadUser.email,
            profilePicture: leadUser.profilePicture,
          }
        : null,
      totalMembers: teamAssocs.length,
      members: teamProjectMembers,
      totalTasks: teamTotalTasks,
      completedTasks: teamCompletedTasks,
      pendingTasks: teamPendingTasks,
      completionPercentage,
      workloadDistribution,
    };
  });

  return { teams: teamsWithStats };
};

//********************************
// GET UNIQUE PROJECT MEMBERS & KPIS
//********************************
export const getProjectMembersService = async (
  workspaceId: string,
  projectId: string,
  filters?: any,
  userId?: string,
  userRole?: string,
) => {
  const project = await assertProjectReadAccess(
    workspaceId,
    projectId,
    userId,
    userRole
  );

  // 1. Collect all assigned team IDs for this project
  const assignedTeamIds: mongoose.Types.ObjectId[] = [];
  if (project.team) {
    assignedTeamIds.push(new mongoose.Types.ObjectId(project.team.toString()));
  }
  if (project.teams && Array.isArray(project.teams)) {
    project.teams.forEach((t) => {
      const id = (t as any)?._id || t;
      if (id) assignedTeamIds.push(new mongoose.Types.ObjectId(id.toString()));
    });
  }

  // 2. Fetch all direct active associations for this project
  const projectAssocs = await AssociationModel.find({
    workspaceId,
    scopeType: AssociationScope.PROJECT,
    scopeId: project._id,
    status: AssociationStatus.ACTIVE,
  }).populate({
    path: "memberId",
    populate: [
      { path: "userId", select: "name email profilePicture" },
      { path: "role", select: "name" },
    ],
  });

  // 3. Fetch active associations for all teams assigned to this project
  let teamAssocs: any[] = [];
  if (assignedTeamIds.length > 0) {
    teamAssocs = await AssociationModel.find({
      workspaceId,
      scopeType: AssociationScope.TEAM,
      scopeId: { $in: assignedTeamIds },
      status: AssociationStatus.ACTIVE,
    })
      .populate({
        path: "memberId",
        populate: [
          { path: "userId", select: "name email profilePicture" },
          { path: "role", select: "name" },
        ],
      })
      .populate("scopeId", "name slug description status");
  }

  // 4. Map member teams
  const memberTeamsMap = new Map<string, any[]>();
  teamAssocs.forEach((ta) => {
    const memId = ta.memberId?._id?.toString();
    const teamDoc = ta.scopeId as any;
    if (memId && teamDoc) {
      const existing = memberTeamsMap.get(memId) || [];
      if (!existing.some((t: any) => t._id?.toString() === teamDoc._id?.toString())) {
        existing.push({
          _id: teamDoc._id,
          name: teamDoc.name,
          slug: teamDoc.slug,
          role: ta.role,
        });
      }
      memberTeamsMap.set(memId, existing);
    }
  });

  // Also collect workspace team memberships for direct project members
  const directMemberIds = projectAssocs
    .map((a) => a.memberId?._id)
    .filter(Boolean);
  if (directMemberIds.length > 0) {
    const additionalTeamAssocs = await AssociationModel.find({
      workspaceId,
      scopeType: AssociationScope.TEAM,
      memberId: { $in: directMemberIds },
      status: AssociationStatus.ACTIVE,
    }).populate("scopeId", "name slug description status");

    additionalTeamAssocs.forEach((ta) => {
      const memId = ta.memberId?.toString();
      const teamDoc = ta.scopeId as any;
      if (memId && teamDoc) {
        const existing = memberTeamsMap.get(memId) || [];
        if (!existing.some((t: any) => t._id?.toString() === teamDoc._id?.toString())) {
          existing.push({
            _id: teamDoc._id,
            name: teamDoc.name,
            slug: teamDoc.slug,
            role: ta.role,
          });
        }
        memberTeamsMap.set(memId, existing);
      }
    });
  }

  // 5. Combine into unique members map
  const uniqueMemberMap = new Map<
    string,
    {
      associationId: any;
      member: any;
      projectRole: AssociationRoleType;
      joinedAt: Date | undefined;
    }
  >();

  // Add direct project members first (their direct project role takes precedence)
  projectAssocs.forEach((assoc) => {
    const mem = assoc.memberId as any;
    if (mem?._id) {
      uniqueMemberMap.set(mem._id.toString(), {
        associationId: assoc._id,
        member: mem,
        projectRole: assoc.role as AssociationRoleType,
        joinedAt: assoc.joinedAt || assoc.createdAt || undefined,
      });
    }
  });

  // Add members from assigned teams (if not already directly joined)
  teamAssocs.forEach((ta) => {
    const mem = ta.memberId as any;
    if (mem?._id && !uniqueMemberMap.has(mem._id.toString())) {
      uniqueMemberMap.set(mem._id.toString(), {
        associationId: ta._id,
        member: mem,
        projectRole: ta.role as AssociationRoleType,
        joinedAt: ta.joinedAt || ta.createdAt || undefined,
      });
    }
  });

  // 6. Aggregate member task stats in this project
  const userIds: mongoose.Types.ObjectId[] = [];
  uniqueMemberMap.forEach(({ member }) => {
    if (member?.userId?._id) {
      userIds.push(new mongoose.Types.ObjectId(member.userId._id.toString()));
    }
  });

  const currentDate = new Date();
  const taskStats = await TaskModel.aggregate([
    {
      $match: {
        project: new mongoose.Types.ObjectId(projectId),
        workspace: new mongoose.Types.ObjectId(workspaceId),
        assignedTo: { $in: userIds },
      },
    },
    { $unwind: "$assignedTo" },
    {
      $match: {
        assignedTo: { $in: userIds },
      },
    },
    {
      $group: {
        _id: "$assignedTo",
        total: { $sum: 1 },
        completed: {
          $sum: { $cond: [{ $eq: ["$status", TaskStatusEnum.DONE] }, 1, 0] },
        },
        inProgress: {
          $sum: { $cond: [{ $eq: ["$status", TaskStatusEnum.IN_PROGRESS] }, 1, 0] },
        },
        pending: {
          $sum: {
            $cond: [
              { $in: ["$status", [TaskStatusEnum.TODO, TaskStatusEnum.BACKLOG]] },
              1,
              0,
            ],
          },
        },
        overdue: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $ne: ["$status", TaskStatusEnum.DONE] },
                  { $ne: ["$dueDate", null] },
                  { $lt: ["$dueDate", currentDate] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);

  const userStatsMap = new Map<string, any>();
  taskStats.forEach((ts) => {
    if (ts._id) {
      userStatsMap.set(ts._id.toString(), ts);
    }
  });

  // 7. Construct unique members array
  const members = Array.from(uniqueMemberMap.values()).map(
    ({ associationId, member: mem, projectRole, joinedAt }) => {
      const u = mem?.userId || {};
      const uId = u._id ? u._id.toString() : "";
      const stats = userStatsMap.get(uId) || {
        total: 0,
        completed: 0,
        inProgress: 0,
        pending: 0,
        overdue: 0,
      };

      const completionPercentage =
        stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

      return {
        associationId,
        memberId: mem?._id,
        user: {
          _id: u._id,
          name: u.name || "Unknown",
          email: u.email || "",
          profilePicture: u.profilePicture || null,
        },
        workspaceRole: mem?.role?.name || "Member",
        projectRole,
        teams: memberTeamsMap.get(mem?._id?.toString()) || [],
        totalAssignedTasks: stats.total,
        completedTasks: stats.completed,
        inProgressTasks: stats.inProgress,
        pendingTasks: stats.pending,
        overdueTasks: stats.overdue,
        completionPercentage,
        joinedAt,
      };
    }
  );

  // Apply query filters if provided
  let filteredMembers = members;
  if (filters?.teamId && filters.teamId.trim() !== "") {
    const filterTeamId = filters.teamId.trim();
    filteredMembers = filteredMembers.filter((m) =>
      m.teams.some((t: any) => t._id?.toString() === filterTeamId)
    );
  }
  if (filters?.role && filters.role.trim() !== "") {
    const filterRole = filters.role.trim().toUpperCase();
    filteredMembers = filteredMembers.filter(
      (m) => m.projectRole?.toUpperCase() === filterRole
    );
  }
  if (filters?.search && filters.search.trim() !== "") {
    const term = filters.search.trim().toLowerCase();
    filteredMembers = filteredMembers.filter(
      (m) =>
        m.user.name.toLowerCase().includes(term) ||
        m.user.email.toLowerCase().includes(term)
    );
  }

  // Sort according to filters.sortBy or default: HEAD first, then LEAD, then MEMBER
  const rolePriority: Record<string, number> = {
    HEAD: 1,
    LEAD: 2,
    MEMBER: 3,
  };

  filteredMembers.sort((a, b) => {
    if (filters?.sortBy === "tasks") {
      return b.totalAssignedTasks - a.totalAssignedTasks;
    }
    if (filters?.sortBy === "completion") {
      return b.completionPercentage - a.completionPercentage;
    }
    if (filters?.sortBy === "name") {
      return a.user.name.localeCompare(b.user.name);
    }
    const pA = rolePriority[a.projectRole] || 4;
    const pB = rolePriority[b.projectRole] || 4;
    if (pA !== pB) return pA - pB;
    return b.totalAssignedTasks - a.totalAssignedTasks;
  });

  return { members: filteredMembers };
};

//********************************
// GET MEMBER TASKS IN PROJECT
//********************************
export const getProjectMemberTasksService = async (
  workspaceId: string,
  projectId: string,
  userId: string,
  currentUserId?: string,
  userRole?: string,
) => {
  await assertProjectReadAccess(workspaceId, projectId, currentUserId, userRole);

  const tasks = await TaskModel.find({
    project: projectId,
    workspace: workspaceId,
    assignedTo: userId,
  })
    .populate("assignedTo", "name email profilePicture")
    .populate({
      path: "project",
      select: "name emoji team",
      populate: {
        path: "team",
        select: "name slug",
      },
    })
    .sort({ createdAt: -1 });

  const currentDate = new Date();
  let completed = 0;
  let inProgress = 0;
  let pending = 0;
  let overdue = 0;

  tasks.forEach((t) => {
    if (t.status === TaskStatusEnum.DONE) {
      completed++;
    } else {
      if (t.status === TaskStatusEnum.IN_PROGRESS) inProgress++;
      else pending++;

      if (t.dueDate && new Date(t.dueDate) < currentDate) {
        overdue++;
      }
    }
  });

  const total = tasks.length;
  const completionPercentage = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    tasks,
    kpis: {
      totalTasks: total,
      completedTasks: completed,
      inProgressTasks: inProgress,
      pendingTasks: pending,
      overdueTasks: overdue,
      completionPercentage,
    },
  };
};
