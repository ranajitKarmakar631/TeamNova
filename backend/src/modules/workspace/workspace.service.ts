import mongoose from "mongoose";
import { Roles, WorkspaceRoles } from "../../common/enums/association.enum";
import MemberModel from "../member/member.model";
import RoleModel from "../member/role-permission.model";
import UserModel from "../user/user.model";
import WorkspaceModel from "./workspace.model";
import { BadRequestException, NotFoundException } from "../../common/utils/appError";
import { TaskStatusEnum } from "../task/task.enum";
import ProjectModel from "../project/project.model";
import { TaskModel } from "../task";
import TeamModel from "../teams/teams.model";
import AssociationModel from "../association/association.model";
import WorkspaceInvitation from "../invite/invite.model";
import CommentModel from "../comment/comment.model";
import CommentReactionModel from "../comment/comment-reaction.model";
import NotificationModel from "../notification/notification.model";
import { getJsonCache, setJsonCache, deleteCache } from "../../redis/redis.service";
import { REDIS_KEYS, REDIS_TTL } from "../../redis/redis.keys";
import { runInTransaction } from "../../common/utils/transaction";
import TaskCounterModel from "../task/task-counter.model";
import MeetingModel from "../meeting/meeting.model";
import MeetingParticipantModel from "../meeting/meeting-participant.model";
import MeetingTopicModel from "../meeting/meeting-topic.model";
import MeetingMinutesModel from "../meeting/meeting-minutes.model";
import MeetingActionItemModel from "../meeting/meeting-action-item.model";
import MeetingActivityModel from "../meeting/meeting-activity.model";

//********************************
// CREATE NEW WORKSPACE
//**************** **************/
export const createWorkspaceService = async (
  userId: string,
  body: {
    name: string;
    description?: string | undefined;
  }
) => {
  const { name, description } = body;

  const user = await UserModel.findById(userId);

  if (!user) {
    throw new NotFoundException("User not found");
  }

  const ownerRole = await RoleModel.findOne({ name: Roles.OWNER });

  if (!ownerRole) {
    throw new NotFoundException("Owner role not found");
  }

  const workspace = new WorkspaceModel({
    name: name,
    description: description,
    owner: user._id,
  });

  await runInTransaction(async (session) => {
    const opts = session ? { session } : undefined;
    await workspace.save(opts);

    const member = new MemberModel({
      userId: user._id,
      workspaceId: workspace._id,
      role: ownerRole._id,
      joinedAt: new Date(),
    });

    await member.save(opts);

    user.currentWorkspace = workspace._id as mongoose.Types.ObjectId;
    await user.save(opts);
  });

  await deleteCache(
    REDIS_KEYS.WORKSPACE_MEMBERS(workspace._id.toString()),
    REDIS_KEYS.WORKSPACE_EXISTS(workspace._id.toString()),
    REDIS_KEYS.USER_SESSION(userId),
    REDIS_KEYS.USER_PROFILE(userId)
  );

  return {
    workspace,
  };
};

//********************************
// GET WORKSPACES USER IS A MEMBER
//**************** **************/
export const getAllWorkspacesUserIsMemberService = async (userId: string) => {
  const memberships = await MemberModel.find({ userId })
    .populate("workspaceId")
    .select("-password")
    .lean()
    .exec();

  // Extract workspace details from memberships
  const workspaces = memberships.map((membership) => membership.workspaceId);

  return { workspaces };
};

export const getWorkspaceByIdService = async (workspaceId: string) => {
  const workspace = await WorkspaceModel.findById(workspaceId).lean();

  if (!workspace) {
    throw new NotFoundException("Workspace not found");
  }

  const members = await MemberModel.find({
    workspaceId,
  })
    .select("userId role joinedAt")
    .populate("role", "name permissions")
    .lean();

  const workspaceWithMembers = {
    ...workspace,
    members,
  };

  return {
    workspace: workspaceWithMembers,
  };
};


export const getWorkspaceMembersService = async (workspaceId: string) => {
  const cacheKey = REDIS_KEYS.WORKSPACE_MEMBERS(workspaceId);
  const cached = await getJsonCache<{ members: any[]; roles: any[] }>(cacheKey);
  if (cached && Array.isArray(cached.members) && cached.members.length > 0) {
    return cached;
  }

  // Fetch all members of the workspace
  const members = await MemberModel.find({
    workspaceId,
  })
    .populate("userId", "name email profilePicture")
    .populate("role", "name")
    .lean();

  const roles = await RoleModel.find(
    {
      name: {
        $in: [
          WorkspaceRoles.OWNER,
          WorkspaceRoles.ADMIN,
          WorkspaceRoles.MANAGER,
          WorkspaceRoles.EMPLOYEE,
          "MEMBER",
          "member",
        ],
      },
    },
    { name: 1, _id: 1 }
  )
    .select("-permission")
    .lean();

  const result = { members, roles };
  if (members.length > 0) {
    await setJsonCache(cacheKey, result, REDIS_TTL.MEMBERS);
  }
  return result;
};

export const getWorkspaceAnalyticsService = async (workspaceId: string) => {
  const cacheKey = REDIS_KEYS.WORKSPACE_ANALYTICS(workspaceId);
  const cached = await getJsonCache<{ analytics: any }>(cacheKey);
  if (cached) {
    return cached;
  }

  const currentDate = new Date();
  const wsObjectId = new mongoose.Types.ObjectId(workspaceId);

  const [facetResult] = await TaskModel.aggregate([
    { $match: { workspace: wsObjectId } },
    {
      $facet: {
        totalTasks: [{ $count: "count" }],
        overdueTasks: [
          {
            $match: {
              dueDate: { $lt: currentDate },
              status: { $ne: TaskStatusEnum.DONE },
            },
          },
          { $count: "count" },
        ],
        completedTasks: [
          { $match: { status: TaskStatusEnum.DONE } },
          { $count: "count" },
        ],
      },
    },
  ]);

  const analytics = {
    totalTasks: facetResult?.totalTasks?.[0]?.count ?? 0,
    overdueTasks: facetResult?.overdueTasks?.[0]?.count ?? 0,
    completedTasks: facetResult?.completedTasks?.[0]?.count ?? 0,
  };

  const result = { analytics };
  await setJsonCache(cacheKey, result, REDIS_TTL.ANALYTICS);
  return result;
};

export const changeMemberRoleService = async (
  workspaceId: string,
  memberId: string,
  roleId: string
) => {
  const workspace = await WorkspaceModel.findById(workspaceId);
  if (!workspace) {
    throw new NotFoundException("Workspace not found");
  }

  const role = await RoleModel.findById(roleId);
  if (!role) {
    throw new NotFoundException("Role not found");
  }

  if (role.name === Roles.OWNER) {
    throw new BadRequestException("Cannot assign Owner role");
  }

  const query = mongoose.isValidObjectId(memberId)
    ? {
        workspaceId,
        $or: [{ _id: memberId }, { userId: memberId }],
      }
    : { workspaceId, userId: memberId };

  const member = await MemberModel.findOne(query);

  if (!member) {
    throw new NotFoundException("Member not found in the workspace");
  }

  const ownerId = workspace.owner || workspace.ownerId;
  if (ownerId && ownerId.toString() === member.userId.toString()) {
    throw new BadRequestException("Cannot change the role of the workspace owner");
  }

  member.role = role._id as any;
  await member.save();

  // Invalidate cached member role and workspace members list
  await deleteCache(
    REDIS_KEYS.WORKSPACE_MEMBER_ROLE(workspaceId, member.userId.toString()),
    REDIS_KEYS.WORKSPACE_MEMBERS(workspaceId)
  );

  return {
    member,
  };
};

export const removeWorkspaceMemberService = async (
  workspaceId: string,
  memberId: string,
  currentUserId: string
) => {
  const workspace = await WorkspaceModel.findById(workspaceId);
  if (!workspace) {
    throw new NotFoundException("Workspace not found");
  }

  const query = mongoose.isValidObjectId(memberId)
    ? {
        workspaceId,
        $or: [{ _id: memberId }, { userId: memberId }],
      }
    : { workspaceId, userId: memberId };

  const member = await MemberModel.findOne(query);
  if (!member) {
    throw new NotFoundException("Member not found in the workspace");
  }

  const ownerId = workspace.owner || workspace.ownerId;
  if (ownerId && ownerId.toString() === member.userId.toString()) {
    throw new BadRequestException("Cannot remove the owner of the workspace");
  }

  await runInTransaction(async (session) => {
    const opts = session ? { session } : undefined;

    // 1. Delete member record
    await MemberModel.findByIdAndDelete(member._id, opts);

    // 2. Cascade delete all associations for this member in this workspace
    await AssociationModel.deleteMany(
      {
        workspaceId,
        memberId: member._id,
      },
      opts
    );

    // 3. Clean up meeting participants, notifications, and comment reactions in this workspace
    await MeetingParticipantModel.deleteMany(
      { workspaceId, userId: member.userId },
      opts
    );
    await NotificationModel.deleteMany(
      { workspace: workspaceId, recipient: member.userId },
      opts
    );
    await CommentReactionModel.deleteMany(
      { workspaceId: workspace._id, userId: member.userId },
      opts
    );

    // 4. Unassign any tasks in this workspace assigned to this user
    await TaskModel.updateMany(
      { workspace: workspaceId, assignedTo: member.userId },
      { $pull: { assignedTo: member.userId } },
      opts
    );

    // 5. Update currentWorkspace if the removed user currently has this workspace active
    const targetUser = await UserModel.findById(member.userId, null, opts);
    if (
      targetUser &&
      targetUser.currentWorkspace?.toString() === workspaceId.toString()
    ) {
      const anotherMembership = await MemberModel.findOne(
        { userId: member.userId },
        null,
        opts
      );
      targetUser.currentWorkspace = anotherMembership
        ? (anotherMembership.workspaceId as any)
        : null;
      await targetUser.save(opts);
    }
  });

  // Invalidate member role, workspace members list, and user profile/session cache
  await deleteCache(
    REDIS_KEYS.WORKSPACE_MEMBER_ROLE(workspaceId, member.userId.toString()),
    REDIS_KEYS.WORKSPACE_MEMBERS(workspaceId),
    REDIS_KEYS.USER_SESSION(member.userId.toString()),
    REDIS_KEYS.USER_PROFILE(member.userId.toString())
  );

  return {
    message: "Member removed from workspace successfully",
  };
};

//********************************
// UPDATE WORKSPACE
//**************** **************/
export const updateWorkspaceByIdService = async (
  workspaceId: string,
  name: string,
  description?: string
) => {
  const workspace = await WorkspaceModel.findById(workspaceId);
  if (!workspace) {
    throw new NotFoundException("Workspace not found");
  }

  // Update the workspace details (allow empty string to clear description)
  if (name !== undefined && name.trim() !== "") {
    workspace.name = name;
  }
  if (description !== undefined) {
    workspace.description = description;
  }
  await workspace.save();

  // Invalidate workspace analytics and cached member user profiles (currentWorkspace name/description)
  const workspaceMembers = await MemberModel.find({ workspaceId })
    .select("userId")
    .lean();
  const cacheKeysToDelete = [
    REDIS_KEYS.WORKSPACE_ANALYTICS(workspaceId),
    ...workspaceMembers.map((m) => REDIS_KEYS.USER_PROFILE(m.userId.toString())),
  ];
  await deleteCache(...cacheKeysToDelete);

  return {
    workspace,
  };
};

export const deleteWorkspaceService = async (
  workspaceId: string,
  userId: string
) => {
  const workspace = await WorkspaceModel.findById(workspaceId);
  if (!workspace) {
    throw new NotFoundException("Workspace not found");
  }

  const ownerId = workspace.owner || workspace.ownerId;
  if (!ownerId || !ownerId.equals(new mongoose.Types.ObjectId(userId))) {
    throw new BadRequestException(
      "You are not authorized to delete this workspace"
    );
  }

  const user = await UserModel.findById(userId);
  if (!user) {
    throw new NotFoundException("User not found");
  }

  // Collect all member userIds before deleting memberships for cache & active-workspace cleanup
  const workspaceMembers = await MemberModel.find({
    workspaceId: workspace._id,
  }).select("userId");
  const affectedUserIds = Array.from(
    new Set(workspaceMembers.map((m) => m.userId?.toString()).filter(Boolean))
  );

  await runInTransaction(async (session) => {
    const opts = session ? { session } : undefined;
    await ProjectModel.deleteMany({ workspace: workspace._id }, opts);
    await TaskModel.deleteMany({ workspace: workspace._id }, opts);
    await TaskCounterModel.deleteMany({ workspace: workspace._id }, opts);
    const workspaceComments = await CommentModel.find(
      { workspace: workspace._id },
      "_id",
      opts
    ).lean();
    if (workspaceComments.length > 0) {
      await CommentReactionModel.deleteMany(
        { comment: { $in: workspaceComments.map((c) => c._id) } },
        opts
      );
    }
    await CommentModel.deleteMany({ workspace: workspace._id }, opts);
    await NotificationModel.deleteMany({ workspace: workspace._id }, opts);
    await TeamModel.deleteMany({ workspaceId: workspace._id }, opts);
    await AssociationModel.deleteMany({ workspaceId: workspace._id }, opts);
    await WorkspaceInvitation.deleteMany({ workspaceId: workspace._id }, opts);
    await MeetingActionItemModel.deleteMany({ workspaceId: workspace._id }, opts);
    await MeetingActivityModel.deleteMany({ workspaceId: workspace._id }, opts);
    await MeetingMinutesModel.deleteMany({ workspaceId: workspace._id }, opts);
    await MeetingTopicModel.deleteMany({ workspaceId: workspace._id }, opts);
    await MeetingParticipantModel.deleteMany({ workspaceId: workspace._id }, opts);
    await MeetingModel.deleteMany({ workspaceId: workspace._id }, opts);
    await MemberModel.deleteMany({ workspaceId: workspace._id }, opts);

    // Clear currentWorkspace for all other affected users pointing at the deleted workspace
    await UserModel.updateMany(
      { _id: { $ne: user._id }, currentWorkspace: workspace._id },
      { $set: { currentWorkspace: null } },
      opts
    );

    if (user?.currentWorkspace?.equals(workspaceId)) {
      const memberWorkspace = await MemberModel.findOne(
        { userId },
        null,
        opts
      );
      user.currentWorkspace = memberWorkspace
        ? memberWorkspace.workspaceId
        : null;

      await user.save(opts);
    }

    await workspace.deleteOne(opts);
  });

  const keysToDelete = [
    REDIS_KEYS.WORKSPACE_EXISTS(workspaceId),
    REDIS_KEYS.WORKSPACE_ANALYTICS(workspaceId),
    REDIS_KEYS.WORKSPACE_MEMBERS(workspaceId),
    ...affectedUserIds.flatMap((uid) => [
      REDIS_KEYS.WORKSPACE_MEMBER_ROLE(workspaceId, uid),
      REDIS_KEYS.USER_SESSION(uid),
      REDIS_KEYS.USER_PROFILE(uid),
    ]),
  ];
  await deleteCache(...keysToDelete);

  return {
    currentWorkspace: user.currentWorkspace,
  };
};
