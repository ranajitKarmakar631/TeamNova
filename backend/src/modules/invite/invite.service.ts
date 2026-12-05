import crypto from "crypto";
import { Types } from "mongoose";
import WorkspaceInvitation, {
  IWorkspaceInvitation,
  InvitationRoleType,
} from "./invite.model";
import WorkspaceModel from "../workspace/workspace.model";
import UserModel from "../user/user.model";
import MemberModel from "../member/member.model";
import RoleModel from "../member/role-permission.model";
import { config } from "../../config/app.config";
import { mailService } from "../mail";
import { logger } from "../../common/utils/logger";
import {
  BadRequestException,
  NotFoundException,
} from "../../common/utils/appError";
import {
  Roles,
  WorkspaceRoles,
  WorkspaceRoleType,
} from "../../common/enums/association.enum";
import {
  CreateBulkEmailInviteInput,
  CreateEmailInviteInput,
  CreateLinkInviteInput,
} from "./invite.validation";
import { deleteCache, getJsonCache, setJsonCache } from "../../redis/redis.service";
import { REDIS_KEYS } from "../../redis/redis.keys";

export const hashToken = (rawToken: string): string => {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
};

export const generateRawToken = (): string => {
  return crypto.randomBytes(32).toString("hex");
};

export const createWorkspaceLinkInviteService = async (
  workspaceId: string,
  userId: string,
  data: Partial<CreateLinkInviteInput>
) => {
  const workspace = await WorkspaceModel.findById(workspaceId);
  if (!workspace) {
    throw new NotFoundException("Workspace not found");
  }

  const role = (data.role || WorkspaceRoles.EMPLOYEE) as InvitationRoleType;
  if (![WorkspaceRoles.ADMIN, WorkspaceRoles.MANAGER, WorkspaceRoles.EMPLOYEE].includes(role)) {
    throw new BadRequestException("Invalid invitation role");
  }

  const expiresInDays = Number(data.expiresInDays) || 7;
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);

  const invitation = await WorkspaceInvitation.create({
    workspaceId: new Types.ObjectId(workspaceId),
    invitedBy: new Types.ObjectId(userId),
    method: "LINK",
    tokenHash,
    role,
    status: "PENDING",
    expiresAt,
    maxUses: data.maxUses ? Number(data.maxUses) : undefined,
    usedCount: 0,
  });

  const inviteUrl = `${config.FRONTEND_ORIGIN}/invite/workspace/${rawToken}/join`;

  const safeInvitation = invitation.toObject();
  delete (safeInvitation as any).tokenHash;

  return {
    invitation: safeInvitation,
    token: rawToken,
    inviteUrl,
  };
};

export const LinkInviteUserService = createWorkspaceLinkInviteService;

export const createWorkspaceEmailInviteService = async (
  workspaceId: string,
  userId: string,
  data: CreateEmailInviteInput
) => {
  const workspace = await WorkspaceModel.findById(workspaceId);
  if (!workspace) {
    throw new NotFoundException("Workspace not found");
  }

  const normalizedEmail = data.email.toLowerCase().trim();

  const existingUser = await UserModel.findOne({ email: normalizedEmail });
  if (existingUser) {
    if (existingUser._id.toString() === userId.toString()) {
      throw new BadRequestException("You cannot invite yourself to the workspace");
    }

    const existingMember = await MemberModel.findOne({
      userId: existingUser._id,
      workspaceId,
    });
    if (existingMember) {
      throw new BadRequestException(
        "User with this email is already a member of this workspace"
      );
    }
  }

  const role = (data.role || WorkspaceRoles.EMPLOYEE) as InvitationRoleType;
  if (![WorkspaceRoles.ADMIN, WorkspaceRoles.MANAGER, WorkspaceRoles.EMPLOYEE].includes(role)) {
    throw new BadRequestException("Invalid invitation role");
  }

  const staleInvites = await WorkspaceInvitation.find({
    workspaceId,
    email: normalizedEmail,
    status: "PENDING",
  }).select("tokenHash");

  if (staleInvites.length > 0) {
    await WorkspaceInvitation.updateMany(
      {
        workspaceId,
        email: normalizedEmail,
        status: "PENDING",
      },
      {
        status: "REVOKED",
      }
    );
    await deleteCache(
      ...staleInvites
        .map((inv) => inv.tokenHash)
        .filter(Boolean)
        .map((hash) => REDIS_KEYS.INVITE_DETAILS(hash))
    );
  }

  const expiresInDays = Number(data.expiresInDays) || 7;
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);

  const invitation = await WorkspaceInvitation.create({
    workspaceId: new Types.ObjectId(workspaceId),
    invitedBy: new Types.ObjectId(userId),
    method: "EMAIL",
    email: normalizedEmail,
    tokenHash,
    role,
    status: "PENDING",
    expiresAt,
    maxUses: 1,
    usedCount: 0,
  });

  const inviteUrl = `${config.FRONTEND_ORIGIN}/invite/workspace/${rawToken}/join`;

  const inviter = await UserModel.findById(userId);
  const inviterName = inviter?.name || "A workspace team member";

  try {
    await mailService.queueMail({
      to: normalizedEmail,
      template: {
        name: "WORKSPACE_INVITATION",
        data: {
          inviterName,
          workspaceName: workspace.name,
          role: invitation.role,
          inviteUrl,
          expiresInDays,
        },
      },
      priority: "high",
      idempotencyKey: `invite:${invitation._id.toString()}`,
      metadata: {
        category: "workspace-invitation",
        workspaceId,
        entityId: invitation._id.toString(),
      },
    });
  } catch (error) {
    logger.error("invite_email_dispatch_failed", {
      invitationId: invitation._id.toString(),
      workspaceId,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const safeInvitation = invitation.toObject();
  delete (safeInvitation as any).tokenHash;

  return {
    invitation: safeInvitation,
    token: rawToken,
    inviteUrl,
  };
};

export const createBulkWorkspaceEmailInviteService = async (
  workspaceId: string,
  userId: string,
  data: CreateBulkEmailInviteInput
) => {
  const workspace = await WorkspaceModel.findById(workspaceId);
  if (!workspace) {
    throw new NotFoundException("Workspace not found");
  }

  const role = (data.role || WorkspaceRoles.EMPLOYEE) as InvitationRoleType;
  if (
    ![
      WorkspaceRoles.ADMIN,
      WorkspaceRoles.MANAGER,
      WorkspaceRoles.EMPLOYEE,
    ].includes(role)
  ) {
    throw new BadRequestException("Invalid invitation role");
  }

  const uniqueEmails = Array.from(
    new Set(data.emails.map((e) => e.toLowerCase().trim()).filter(Boolean))
  );

  // Batch-lookup existing users and workspace members (no N+1 queries)
  const existingUsers = await UserModel.find({ email: { $in: uniqueEmails } })
    .select("_id email")
    .lean();
  const userByEmail = new Map(
    existingUsers.map((u) => [u.email.toLowerCase(), u])
  );

  const existingUserIds = existingUsers.map((u) => u._id);
  const existingMembers =
    existingUserIds.length > 0
      ? await MemberModel.find({
          workspaceId,
          userId: { $in: existingUserIds },
        })
          .select("userId")
          .lean()
      : [];
  const memberUserIds = new Set(
    existingMembers.map((m) => m.userId.toString())
  );

  const skipped: Array<{ email: string; reason: string }> = [];
  const eligibleEmails: string[] = [];

  for (const email of uniqueEmails) {
    const existingUser = userByEmail.get(email);
    if (existingUser) {
      if (existingUser._id.toString() === userId.toString()) {
        skipped.push({
          email,
          reason: "You cannot invite yourself to the workspace",
        });
        continue;
      }
      if (memberUserIds.has(existingUser._id.toString())) {
        skipped.push({
          email,
          reason: "User is already a member of this workspace",
        });
        continue;
      }
    }
    eligibleEmails.push(email);
  }

  if (eligibleEmails.length === 0) {
    return {
      invitations: [],
      sent: [] as string[],
      skipped,
      failed: [] as Array<{ email: string; reason: string }>,
      summary: {
        total: uniqueEmails.length,
        sent: 0,
        skipped: skipped.length,
        failed: 0,
      },
    };
  }

  // Batch-revoke stale pending invitations for eligible emails
  const staleInvites = await WorkspaceInvitation.find({
    workspaceId,
    email: { $in: eligibleEmails },
    status: "PENDING",
  }).select("+tokenHash");

  if (staleInvites.length > 0) {
    await WorkspaceInvitation.updateMany(
      {
        workspaceId,
        email: { $in: eligibleEmails },
        status: "PENDING",
      },
      { status: "REVOKED" }
    );
    const cacheKeys = staleInvites
      .map((inv) => inv.tokenHash)
      .filter(Boolean)
      .map((hash) => REDIS_KEYS.INVITE_DETAILS(hash));
    if (cacheKeys.length > 0) {
      await deleteCache(...cacheKeys);
    }
  }

  const expiresInDays = Number(data.expiresInDays) || 7;
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
  const inviter = await UserModel.findById(userId).select("name").lean();
  const inviterName = inviter?.name || "A workspace team member";

  const prepared = eligibleEmails.map((email) => {
    const rawToken = generateRawToken();
    const tokenHash = hashToken(rawToken);
    return {
      email,
      rawToken,
      doc: {
        workspaceId: new Types.ObjectId(workspaceId),
        invitedBy: new Types.ObjectId(userId),
        method: "EMAIL" as const,
        email,
        tokenHash,
        role,
        status: "PENDING" as const,
        expiresAt,
        maxUses: 1,
        usedCount: 0,
      },
    };
  });

  const createdDocs = await WorkspaceInvitation.insertMany(
    prepared.map((p) => p.doc)
  );

  // Enqueue invitation emails in bulk with per-invitation idempotency keys
  const emailResults = await mailService.queueBulkMail(
    prepared.map((p, idx) => {
      const inviteUrl = `${config.FRONTEND_ORIGIN}/invite/workspace/${p.rawToken}/join`;
      const invitationId = createdDocs[idx]._id.toString();
      return {
        to: p.email,
        template: {
          name: "WORKSPACE_INVITATION" as const,
          data: {
            inviterName,
            workspaceName: workspace.name,
            role,
            inviteUrl,
            expiresInDays,
          },
        },
        priority: "high" as const,
        idempotencyKey: `invite:${invitationId}`,
        metadata: {
          category: "workspace-invitation-bulk",
          workspaceId,
          entityId: invitationId,
        },
      };
    })
  );

  const sent: string[] = [];
  const failed: Array<{ email: string; reason: string }> = [];

  emailResults.forEach((res, idx) => {
    const targetEmail = prepared[idx].email;
    if (res.status !== "FAILED" && res.status !== "DEAD_LETTER") {
      sent.push(targetEmail);
    } else {
      failed.push({
        email: targetEmail,
        reason: res.error || "Failed to enqueue email",
      });
    }
  });

  const safeInvitations = createdDocs.map((doc) => {
    const obj = doc.toObject();
    delete (obj as any).tokenHash;
    return obj;
  });

  return {
    invitations: safeInvitations,
    sent,
    skipped,
    failed,
    summary: {
      total: uniqueEmails.length,
      sent: sent.length,
      skipped: skipped.length,
      failed: failed.length,
    },
  };
};

export const getInvitationDetailsService = async (token: string) => {
  const tokenHash = hashToken(token);
  const cacheKey = REDIS_KEYS.INVITE_DETAILS(tokenHash);

  const cached = await getJsonCache<any>(cacheKey);
  if (cached) {
    return cached;
  }

  const invitation = await WorkspaceInvitation.findOne({ tokenHash })
    .populate("workspaceId", "name description")
    .populate("invitedBy", "name");

  if (!invitation) {
    const workspace = await WorkspaceModel.findOne({ inviteCode: token });
    if (workspace) {
      return {
        isLegacyCode: true,
        workspace: {
          _id: workspace._id,
          name: workspace.name,
          description: workspace.description,
        },
        role: WorkspaceRoles.EMPLOYEE,
        method: "LINK",
        status: "PENDING",
      };
    }

    throw new NotFoundException("Invalid or non-existent invitation");
  }

  if (invitation.status === "REVOKED") {
    throw new BadRequestException("This invitation has been revoked");
  }

  if (invitation.status === "EXPIRED" || new Date() > invitation.expiresAt) {
    if (invitation.status !== "EXPIRED") {
      invitation.status = "EXPIRED";
      await invitation.save();
    }
    throw new BadRequestException("This invitation has expired");
  }

  if (invitation.maxUses && invitation.usedCount >= invitation.maxUses) {
    throw new BadRequestException(
      "This invitation link has reached its maximum usage limit"
    );
  }

  if (invitation.method === "EMAIL" && invitation.status === "ACCEPTED") {
    throw new BadRequestException(
      "This invitation has already been accepted"
    );
  }

  const result = {
    isLegacyCode: false,
    workspace: invitation.workspaceId,
    inviter: invitation.invitedBy,
    role: invitation.role,
    method: invitation.method,
    requiresEmailMatch: invitation.method === "EMAIL",
    expiresAt: invitation.expiresAt,
    status: invitation.status,
  };

  await setJsonCache(cacheKey, result, 300);

  return result;
};

export const acceptInvitationService = async (
  userId: string,
  token: string
) => {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new NotFoundException("User not found");
  }

  const tokenHash = hashToken(token);
  const invitation = await WorkspaceInvitation.findOne({ tokenHash });

  if (!invitation) {
    const workspace = await WorkspaceModel.findOne({ inviteCode: token }).exec();
    if (workspace) {
      const existingMember = await MemberModel.findOne({
        userId,
        workspaceId: workspace._id,
      }).exec();

      if (existingMember) {
        throw new BadRequestException(
          "You are already a member of this workspace"
        );
      }

      let role = await RoleModel.findOne({ name: Roles.EMPLOYEE });
      if (!role) {
        role = await RoleModel.findOne({ name: Roles.MEMBER });
      }
      if (!role) {
        throw new NotFoundException("Role not found");
      }

      const newMember = await MemberModel.create({
        userId,
        workspaceId: workspace._id,
        role: role._id,
      });

      user.currentWorkspace = workspace._id;
      await user.save();

      await deleteCache(
        REDIS_KEYS.WORKSPACE_MEMBER_ROLE(workspace._id.toString(), userId),
        REDIS_KEYS.WORKSPACE_MEMBERS(workspace._id.toString()),
        REDIS_KEYS.USER_SESSION(userId),
        REDIS_KEYS.USER_PROFILE(userId)
      );

      return {
        workspaceId: workspace._id,
        role: role.name,
        memberId: newMember._id,
      };
    }

    throw new NotFoundException("Invalid or non-existent invitation");
  }

  if (invitation.status === "REVOKED") {
    throw new BadRequestException("This invitation has been revoked");
  }

  if (invitation.status === "EXPIRED" || new Date() > invitation.expiresAt) {
    if (invitation.status !== "EXPIRED") {
      invitation.status = "EXPIRED";
      await invitation.save();
    }
    throw new BadRequestException("This invitation has expired");
  }

  if (invitation.maxUses && invitation.usedCount >= invitation.maxUses) {
    throw new BadRequestException(
      "This invitation link has reached its maximum usage limit"
    );
  }

  // Check email-specific validation
  if (invitation.method === "EMAIL") {
    if (invitation.status === "ACCEPTED") {
      throw new BadRequestException("This invitation has already been accepted");
    }

    if (
      invitation.email &&
      user.email.toLowerCase() !== invitation.email.toLowerCase()
    ) {
      throw new BadRequestException(
        `This invitation was sent to ${invitation.email}. Please sign in with that account to accept it.`
      );
    }
  }

  // Check if user is already a member
  const existingMember = await MemberModel.findOne({
    userId,
    workspaceId: invitation.workspaceId,
  });

  if (existingMember) {
    throw new BadRequestException(
      "You are already a member of this workspace"
    );
  }

  // Resolve Role
  let roleDoc = await RoleModel.findOne({ name: invitation.role });
  if (!roleDoc) {
    roleDoc = await RoleModel.findOne({ name: WorkspaceRoles.EMPLOYEE });
  }
  if (!roleDoc) {
    roleDoc = await RoleModel.findOne({ name: Roles.MEMBER });
  }
  if (!roleDoc) {
    throw new NotFoundException(`Role ${invitation.role} not found in database`);
  }

  // Atomically claim a usage slot before creating membership (prevents maxUses race)
  const now = new Date();
  const atomicFilter: Record<string, any> = {
    _id: invitation._id,
    status: "PENDING",
    expiresAt: { $gt: now },
  };
  if (invitation.maxUses) {
    atomicFilter.usedCount = { $lt: invitation.maxUses };
  }

  const claimedInvitation = await WorkspaceInvitation.findOneAndUpdate(
    atomicFilter,
    {
      $inc: { usedCount: 1 },
      $addToSet: { acceptedBy: user._id },
    },
    { new: true }
  );

  if (!claimedInvitation) {
    throw new BadRequestException(
      "This invitation is no longer valid or has reached its maximum usage limit"
    );
  }

  if (
    claimedInvitation.method === "EMAIL" ||
    (claimedInvitation.maxUses &&
      claimedInvitation.usedCount >= claimedInvitation.maxUses)
  ) {
    claimedInvitation.status = "ACCEPTED";
    claimedInvitation.acceptedAt = now;
    await claimedInvitation.save();
  }

  // Create member record
  const newMember = await MemberModel.create({
    userId,
    workspaceId: invitation.workspaceId,
    role: roleDoc._id,
  });

  // Set user's currentWorkspace
  user.currentWorkspace = invitation.workspaceId;
  await user.save();

  await deleteCache(
    REDIS_KEYS.WORKSPACE_MEMBER_ROLE(invitation.workspaceId.toString(), userId),
    REDIS_KEYS.WORKSPACE_MEMBERS(invitation.workspaceId.toString()),
    REDIS_KEYS.USER_SESSION(userId),
    REDIS_KEYS.USER_PROFILE(userId),
    REDIS_KEYS.INVITE_DETAILS(tokenHash)
  );

  return {
    workspaceId: invitation.workspaceId,
    role: invitation.role,
    memberId: newMember._id,
  };
};

export const getWorkspaceInvitationsService = async (workspaceId: string) => {
  const invitations = await WorkspaceInvitation.find({ workspaceId })
    .select("-tokenHash")
    .populate("invitedBy", "name email profilePicture")
    .sort({ createdAt: -1 });

  return { invitations };
};

export const revokeInvitationService = async (
  workspaceId: string,
  invitationId: string
) => {
  const invitation = await WorkspaceInvitation.findOne({
    _id: invitationId,
    workspaceId,
  }).select("+tokenHash");

  if (!invitation) {
    throw new NotFoundException("Invitation not found");
  }

  invitation.status = "REVOKED";
  await invitation.save();

  if (invitation.tokenHash) {
    await deleteCache(REDIS_KEYS.INVITE_DETAILS(invitation.tokenHash));
  }

  return { message: "Invitation revoked successfully" };
};
