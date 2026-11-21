import mongoose from "mongoose";
import { ErrorCodeEnum } from "../../common/enums/error-code.enum";
import { Roles, WorkspaceRoles, AssociationRoles, AssociationScope } from "../../common/enums/association.enum";
import MemberModel from "./member.model";
import RoleModel from "./role-permission.model";
import WorkspaceModel from "../workspace/workspace.model";
import AssociationModel, { AssociationStatus } from "../association/association.model";
import TeamModel from "../teams/teams.model";
import ProjectModel from "../project/project.model";
import TaskModel from "../task/task.model";
import { TaskStatusEnum } from "../task/task.enum";
import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "../../common/utils/appError";
import { redis } from "../../redis/redis.service";
import { REDIS_KEYS, REDIS_TTL } from "../../redis/redis.keys";
import { acceptInvitationService } from "../invite/invite.service";

export const getMemberRoleInWorkspace = async (
  userId: string,
  workspaceId: string
) => {
  const roleKey = REDIS_KEYS.WORKSPACE_MEMBER_ROLE(workspaceId, userId);

  // 1. Check Redis for cached membership role
  try {
    const cachedRole = await redis.get(roleKey);
    if (cachedRole) {
      if (cachedRole === "__NOT_MEMBER__") {
        throw new UnauthorizedException(
          "You are not a member of this workspace",
          ErrorCodeEnum.ACCESS_UNAUTHORIZED
        );
      }
      return { role: cachedRole };
    }
  } catch (err) {
    if (err instanceof UnauthorizedException) throw err;
    console.warn("[Redis] Failed to read member role cache:", err);
  }

  // 2. Validate workspace existence (cached in Redis)
  const workspaceExistsKey = REDIS_KEYS.WORKSPACE_EXISTS(workspaceId);
  let workspaceExists = false;
  try {
    const cachedExists = await redis.get(workspaceExistsKey);
    if (cachedExists === "1") {
      workspaceExists = true;
    }
  } catch (err) {
    console.warn("[Redis] Failed to check workspace existence cache:", err);
  }

  if (!workspaceExists) {
    const workspace = await WorkspaceModel.exists({ _id: workspaceId });
    if (!workspace) {
      throw new NotFoundException("Workspace not found");
    }
    try {
      await redis.set(workspaceExistsKey, "1", "EX", REDIS_TTL.LONG);
    } catch (err) {
      console.warn("[Redis] Failed to cache workspace existence:", err);
    }
  }

  // 3. Query membership & role from MongoDB
  const member = await MemberModel.findOne({
    userId,
    workspaceId,
  }).populate("role").lean();

  if (!member || !member.role) {
    try {
      await redis.set(roleKey, "__NOT_MEMBER__", "EX", REDIS_TTL.NEGATIVE);
    } catch (err) {
      console.warn("[Redis] Failed to set negative member role cache:", err);
    }
    throw new UnauthorizedException(
      "You are not a member of this workspace",
      ErrorCodeEnum.ACCESS_UNAUTHORIZED
    );
  }

  const roleName =
    (member.role as any)?.name ||
    (typeof member.role === "string" ? member.role : undefined);

  if (!roleName) {
    throw new UnauthorizedException(
      "You are not a member of this workspace",
      ErrorCodeEnum.ACCESS_UNAUTHORIZED
    );
  }

  try {
    await redis.set(roleKey, roleName, "EX", REDIS_TTL.ROLE);
  } catch (err) {
    console.warn("[Redis] Failed to cache member role:", err);
  }

  return { role: roleName };
};

export const joinWorkspaceByInviteService = async (
  userId: string,
  inviteCode: string
) => {
  return acceptInvitationService(userId, inviteCode);
};

//********************************
// GET MEMBER DETAILS IN WORKSPACE
//********************************
export const getMemberDetailsInWorkspaceService = async (
  currentUserId: string,
  workspaceId: string,
  memberIdOrUserId: string
) => {
  // Validate workspace access for the current user
  await getMemberRoleInWorkspace(currentUserId, workspaceId);

  // Validate memberIdOrUserId
  if (!mongoose.Types.ObjectId.isValid(memberIdOrUserId)) {
    throw new BadRequestException("Invalid member ID format");
  }

  const memberObjectId = new mongoose.Types.ObjectId(memberIdOrUserId);

  // Find member in this workspace
  const member = await MemberModel.findOne({
    workspaceId,
    $or: [{ _id: memberObjectId }, { userId: memberObjectId }],
  })
    .populate("userId", "name email profilePicture")
    .populate("role", "name")
    .lean();

  if (!member || !member.userId) {
    throw new NotFoundException("Member not found in this workspace");
  }

  const targetMemberId = member._id;
  const targetUser: any = member.userId;
  const targetUserId = targetUser._id;

  // Fetch Workspace details
  const workspace = await WorkspaceModel.findById(workspaceId)
    .populate("owner", "name email profilePicture")
    .lean();

  if (!workspace) {
    throw new NotFoundException("Workspace not found");
  }

  // 1. Fetch Teams for this member in this workspace
  const [teamAssocs, createdTeams] = await Promise.all([
    AssociationModel.find({
      workspaceId,
      memberId: targetMemberId,
      scopeType: AssociationScope.TEAM,
      status: AssociationStatus.ACTIVE,
    })
      .select("scopeId role joinedAt")
      .lean(),
    TeamModel.find({
      workspaceId,
      createdBy: targetUserId,
    })
      .select("_id")
      .lean(),
  ]);

  const teamIdsSet = new Set<string>();
  const teamRoleMap = new Map<string, string>();
  teamAssocs.forEach((a) => {
    const idStr = a.scopeId.toString();
    teamIdsSet.add(idStr);
    teamRoleMap.set(idStr, a.role);
  });
  createdTeams.forEach((t) => {
    const idStr = t._id.toString();
    teamIdsSet.add(idStr);
    if (!teamRoleMap.has(idStr)) {
      teamRoleMap.set(idStr, "CREATOR");
    }
  });

  const allTeamObjectIds = Array.from(teamIdsSet).map(
    (id) => new mongoose.Types.ObjectId(id)
  );

  const rawTeams = await TeamModel.find({
    _id: { $in: allTeamObjectIds },
    workspaceId,
  })
    .populate("projectId", "name emoji")
    .lean();

  const teams = rawTeams.map((team) => ({
    _id: team._id,
    name: team.name,
    slug: team.slug,
    description: team.description,
    status: team.status,
    role: teamRoleMap.get(team._id.toString()) || "MEMBER",
    project: team.projectId
      ? {
          _id: (team.projectId as any)._id,
          name: (team.projectId as any).name,
          emoji: (team.projectId as any).emoji,
        }
      : null,
    createdAt: (team as any).createdAt,
  }));

  // 2. Fetch Projects for this member in this workspace
  const [projectAssocs, teamLinkedProjects, createdProjects] = await Promise.all([
    AssociationModel.find({
      workspaceId,
      memberId: targetMemberId,
      scopeType: AssociationScope.PROJECT,
      status: AssociationStatus.ACTIVE,
    })
      .select("scopeId role joinedAt")
      .lean(),
    TeamModel.find({
      _id: { $in: allTeamObjectIds },
      workspaceId,
      projectId: { $ne: null },
    })
      .select("projectId")
      .lean(),
    ProjectModel.find({
      workspace: workspaceId,
      $or: [
        { createdBy: targetUserId },
        ...(allTeamObjectIds.length > 0
          ? [
              { team: { $in: allTeamObjectIds } },
              { teams: { $in: allTeamObjectIds } },
            ]
          : []),
      ],
    })
      .select("_id")
      .lean(),
  ]);

  const projectIdsSet = new Set<string>();
  const projectRoleMap = new Map<string, string>();
  projectAssocs.forEach((a) => {
    const idStr = a.scopeId.toString();
    projectIdsSet.add(idStr);
    projectRoleMap.set(idStr, a.role);
  });
  teamLinkedProjects.forEach((t) => {
    if (t.projectId) {
      projectIdsSet.add(t.projectId.toString());
    }
  });
  createdProjects.forEach((p) => {
    const idStr = p._id.toString();
    projectIdsSet.add(idStr);
    if (!projectRoleMap.has(idStr)) {
      projectRoleMap.set(idStr, "CREATOR");
    }
  });

  const memberRoleName =
    (typeof member.role === "object" && member.role !== null
      ? (member.role as any).name
      : member.role) || "EMPLOYEE";

  // If the member is workspace OWNER or ADMIN and has no explicit associations, include workspace projects
  if (
    projectIdsSet.size === 0 &&
    (memberRoleName === WorkspaceRoles.OWNER ||
      memberRoleName === WorkspaceRoles.ADMIN ||
      memberRoleName === "OWNER" ||
      memberRoleName === "ADMIN")
  ) {
    const allWorkspaceProjects = await ProjectModel.find({
      workspace: workspaceId,
    })
      .select("_id")
      .lean();
    allWorkspaceProjects.forEach((p) => projectIdsSet.add(p._id.toString()));
  }

  const allProjectObjectIds = Array.from(projectIdsSet).map(
    (id) => new mongoose.Types.ObjectId(id)
  );

  const rawProjects = await ProjectModel.find({
    _id: { $in: allProjectObjectIds },
    workspace: workspaceId,
  })
    .populate("team", "name")
    .lean();

  const projects = rawProjects.map((proj) => ({
    _id: proj._id,
    name: proj.name,
    emoji: proj.emoji || "📊",
    description: proj.description || null,
    role: projectRoleMap.get(proj._id.toString()) || "MEMBER",
    team: proj.team
      ? { _id: (proj.team as any)._id, name: (proj.team as any).name }
      : null,
    createdAt: (proj as any).createdAt,
  }));

  // 3. Fetch Tasks assigned to this member in this workspace
  const tasks = await TaskModel.find({
    workspace: workspaceId,
    assignedTo: targetUserId,
  })
    .populate("project", "name emoji")
    .populate("team", "name")
    .sort({ updatedAt: -1 })
    .lean();

  const completedTasks = tasks.filter((t) => t.status === TaskStatusEnum.DONE);
  const inProgressTasks = tasks.filter(
    (t) =>
      t.status === TaskStatusEnum.IN_PROGRESS ||
      t.status === TaskStatusEnum.IN_REVIEW
  );
  const todoTasks = tasks.filter(
    (t) =>
      t.status === TaskStatusEnum.TODO ||
      t.status === TaskStatusEnum.BACKLOG
  );

  const completedTaskList = completedTasks.map((t) => ({
    _id: t._id,
    taskCode: t.taskCode,
    title: t.title,
    description: t.description || null,
    priority: t.priority,
    status: t.status,
    dueDate: t.dueDate || null,
    project: t.project
      ? {
          _id: (t.project as any)._id,
          name: (t.project as any).name,
          emoji: (t.project as any).emoji || "📊",
        }
      : null,
    team: t.team
      ? { _id: (t.team as any)._id, name: (t.team as any).name }
      : null,
    createdAt: (t as any).createdAt,
    updatedAt: (t as any).updatedAt,
  }));

  return {
    member: {
      _id: member._id,
      user: {
        _id: targetUser._id,
        name: targetUser.name,
        email: targetUser.email,
        profilePicture: targetUser.profilePicture || null,
      },
      role: member.role,
      joinedAt: member.joinedAt,
      createdAt: (member as any).createdAt,
    },
    workspace: {
      _id: workspace._id,
      name: workspace.name,
      description: workspace.description || null,
      owner: workspace.owner
        ? {
            _id: (workspace.owner as any)._id,
            name: (workspace.owner as any).name,
            email: (workspace.owner as any).email,
            profilePicture: (workspace.owner as any).profilePicture || null,
          }
        : null,
      createdAt: (workspace as any).createdAt,
    },
    projects: {
      count: projects.length,
      items: projects,
    },
    teams: {
      count: teams.length,
      items: teams,
    },
    tasks: {
      completedCount: completedTasks.length,
      totalCount: tasks.length,
      inProgressCount: inProgressTasks.length,
      todoCount: todoTasks.length,
      completionRate:
        tasks.length > 0
          ? Math.round((completedTasks.length / tasks.length) * 100)
          : 0,
      completedTasks: completedTaskList,
    },
  };
};
