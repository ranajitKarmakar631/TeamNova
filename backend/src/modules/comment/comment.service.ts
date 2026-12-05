import mongoose, { ClientSession } from "mongoose";
import CommentModel, { CommentDocument } from "./comment.model";
import CommentReactionModel from "./comment-reaction.model";
import TaskModel from "../task/task.model";
import UserModel from "../user/user.model";
import MemberModel from "../member/member.model";
import { getMemberRoleInWorkspace } from "../member/member.service";
import { assertProjectReadAccess } from "../project/project.service";
import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "../../common/utils/appError";
import {
  Permissions,
  WorkspaceRoles,
} from "../../common/enums/association.enum";
import { roleGuard } from "../../common/utils/roleGuard";
import { runInTransaction } from "../../common/utils/transaction";
import {
  insertOutboxEvent,
  triggerOutboxDispatchNow,
} from "../outbox";
import { OutboxEventType } from "../outbox/outbox.model";
import { NotificationTypeEnum } from "../notification";
import { MAX_MENTIONS_PER_COMMENT } from "./comment.validation";

export interface CreateCommentInput {
  content: any;
  parentId?: string | null;
  mentions?: string[];
  attachments?: Array<{
    name: string;
    url: string;
    size?: number;
    type?: string;
  }>;
  idempotencyKey?: string;
}

export interface GetCommentsQueryInput {
  pageNumber?: number;
  pageSize?: number;
  cursor?: string;
  sortOrder?: "asc" | "desc";
  parentId?: string | null;
}

// Helper to extract readable plain text from string or Lexical JSON AST
export const extractPlainTextFromContent = (content: any): string => {
  if (!content) return "";
  if (typeof content === "object" && content.isEncrypted) return "🔒 Encrypted comment";
  if (typeof content === "string") return content.trim();

  const textPieces: string[] = [];
  const traverse = (node: any) => {
    if (!node) return;
    if (node.text && typeof node.text === "string") {
      textPieces.push(node.text.trim());
    }
    if (Array.isArray(node.children)) {
      node.children.forEach(traverse);
    }
  };

  traverse(content.root || content);
  return textPieces.filter(Boolean).join(" ").trim();
};

// Helper to extract mentioned user IDs from Lexical JSON AST
export const extractMentionsFromLexicalContent = (content: any): string[] => {
  if (!content || typeof content !== "object" || content.isEncrypted) return [];
  const mentionIds: string[] = [];

  const traverse = (node: any) => {
    if (!node) return;
    if (node.type === "mention" && node.mentionId) {
      mentionIds.push(String(node.mentionId));
    }
    if (Array.isArray(node.children)) {
      node.children.forEach(traverse);
    }
  };

  traverse(content.root || content);
  return Array.from(new Set(mentionIds));
};

// Encode cursor for deterministic pagination
export const encodeCursor = (createdAt: Date, id: mongoose.Types.ObjectId | string): string => {
  return Buffer.from(
    JSON.stringify({
      createdAt: createdAt.toISOString(),
      id: id.toString(),
    })
  ).toString("base64");
};

// Decode cursor
export const decodeCursor = (
  cursorStr: string
): { createdAt: Date; id: string } | null => {
  try {
    const raw = Buffer.from(cursorStr, "base64").toString("utf-8");
    const parsed = JSON.parse(raw);
    if (parsed.createdAt && parsed.id) {
      return {
        createdAt: new Date(parsed.createdAt),
        id: String(parsed.id),
      };
    }
    return null;
  } catch {
    return null;
  }
};

const assertTaskProjectAccess = async (
  workspaceId: string,
  taskId: mongoose.Types.ObjectId | string,
  userId: string,
  role: string
) => {
  const task = await TaskModel.findOne({
    _id: taskId,
    workspace: workspaceId,
  })
    .select("project")
    .lean();

  if (!task) {
    throw new NotFoundException("Task not found or does not belong to this workspace");
  }

  await assertProjectReadAccess(workspaceId, task.project.toString(), userId, role);
  return task;
};

/**
 * 1. Create a comment or reply with full ACID transaction and Transactional Outbox
 */
export const createCommentService = async (
  workspaceId: string,
  taskId: string,
  userId: string,
  data: CreateCommentInput
) => {
  // 1. Verify workspace membership and read permissions
  const { role } = await getMemberRoleInWorkspace(userId, workspaceId);
  roleGuard(role, [Permissions.TASK_READ]);

  // 2. Verify task belongs strictly to this workspace
  const task = await TaskModel.findOne({
    _id: taskId,
    workspace: workspaceId,
  });

  if (!task) {
    throw new NotFoundException("Task not found or does not belong to this workspace");
  }

  // Enforce project-level visibility for EMPLOYEE roles
  await assertProjectReadAccess(workspaceId, task.project.toString(), userId, role);

  // 3. Mention extraction and active member validation
  const allMentionIdStrings = new Set<string>([
    ...(Array.isArray(data.mentions) ? data.mentions : []),
    ...extractMentionsFromLexicalContent(data.content),
  ]);

  const candidateObjectIds = Array.from(allMentionIdStrings)
    .filter((id) => mongoose.isValidObjectId(id))
    .slice(0, MAX_MENTIONS_PER_COMMENT)
    .map((id) => new mongoose.Types.ObjectId(id));

  let validMentionIds: mongoose.Types.ObjectId[] = [];
  if (candidateObjectIds.length > 0) {
    const validMembers = await MemberModel.find({
      workspaceId,
      userId: { $in: candidateObjectIds },
    }).select("userId");

    validMentionIds = validMembers.map(
      (m) => new mongoose.Types.ObjectId(m.userId.toString())
    );
  }

  // Detect content format
  let contentFormat: "lexical" | "plaintext" | "encrypted" = "lexical";
  if (typeof data.content === "string") {
    contentFormat = "plaintext";
  } else if (data.content && typeof data.content === "object" && data.content.isEncrypted) {
    contentFormat = "encrypted";
  }

  // 4. Execute atomic transaction (Comment + Counters + Outbox)
  const createdComment = await runInTransaction(async (session) => {
    let rootParentId: mongoose.Types.ObjectId | null = null;
    let parentComment: CommentDocument | null = null;

    if (data.parentId) {
      if (!mongoose.isValidObjectId(data.parentId)) {
        throw new BadRequestException("Invalid parent comment ID");
      }

      parentComment = await CommentModel.findOne(
        {
          _id: data.parentId,
          task: taskId,
          workspace: workspaceId,
        },
        null,
        { session }
      );

      if (!parentComment) {
        throw new NotFoundException("Parent comment not found in this task");
      }

      const parentIdObj = parentComment._id as mongoose.Types.ObjectId;
      rootParentId = parentComment.rootParentId || parentIdObj;

      // Increment directReplyCount, replyCount, totalReplyCount on parent
      await CommentModel.findByIdAndUpdate(
        parentIdObj,
        {
          $inc: { directReplyCount: 1, replyCount: 1, totalReplyCount: 1 },
        },
        { session }
      );

      // If parent is not root, also increment totalReplyCount on rootParent
      if (
        parentComment.rootParentId &&
        parentComment.rootParentId.toString() !== parentIdObj.toString()
      ) {
        await CommentModel.findByIdAndUpdate(
          parentComment.rootParentId,
          {
            $inc: { totalReplyCount: 1, replyCount: 1 },
          },
          { session }
        );
      }
    }

    // Insert comment
    const commentDocs = await CommentModel.create(
      [
        {
          task: taskId,
          workspace: workspaceId,
          project: task.project,
          author: userId,
          content: data.content,
          contentFormat,
          contentVersion: 1,
          parentId: data.parentId ? new mongoose.Types.ObjectId(data.parentId) : null,
          rootParentId,
          directReplyCount: 0,
          totalReplyCount: 0,
          replyCount: 0,
          mentions: validMentionIds,
          attachments: data.attachments || [],
          reactions: [],
          editVersion: 1,
        },
      ],
      { session }
    );

    const comment = commentDocs[0];

    // Atomically increment task commentCount
    await TaskModel.findByIdAndUpdate(
      taskId,
      { $inc: { commentCount: 1 } },
      { session }
    );

    // Prepare notifications payload for Transactional Outbox
    const authorUser = await UserModel.findById(userId).select("name").lean();
    const authorName = authorUser?.name || "A team member";
    const plainSnippet = extractPlainTextFromContent(data.content);
    const displaySnippet = plainSnippet.slice(0, 100);
    const snippetSuffix = plainSnippet.length > 100 ? "..." : "";

    const commonNotificationData = {
      taskId: String(task._id),
      commentId: String(comment._id),
      taskCode: task.taskCode,
      projectId: String(task.project),
      workspaceId: String(workspaceId),
      idempotencyKey: `comment-${comment._id}`,
    };

    const recipientSet = new Set<string>();
    const notificationsToQueue: Array<{
      recipient: string;
      sender: string;
      workspaceId: string;
      type: NotificationTypeEnum;
      title: string;
      message: string;
      data: Record<string, any>;
    }> = [];

    // Exclude author from notifications
    recipientSet.add(String(userId));

    // 1. Mentions
    for (const mentionId of validMentionIds) {
      const idStr = mentionId.toString();
      if (!recipientSet.has(idStr)) {
        recipientSet.add(idStr);
        notificationsToQueue.push({
          recipient: idStr,
          sender: userId,
          workspaceId,
          type: NotificationTypeEnum.GENERAL,
          title: `Mentioned by ${authorName}`,
          message: `${authorName} mentioned you in a comment on "${task.title}"`,
          data: commonNotificationData,
        });
      }
    }

    // 2. Parent comment author (if reply)
    if (parentComment && parentComment.author) {
      const parentAuthorId = (
        (parentComment.author as any)?._id || parentComment.author
      )?.toString();
      if (parentAuthorId && !recipientSet.has(parentAuthorId)) {
        recipientSet.add(parentAuthorId);
        notificationsToQueue.push({
          recipient: parentAuthorId,
          sender: userId,
          workspaceId,
          type: NotificationTypeEnum.GENERAL,
          title: `Reply from ${authorName}`,
          message: `${authorName} replied to your comment on "${task.title}": "${displaySnippet}${snippetSuffix}"`,
          data: commonNotificationData,
        });
      }
    }

    // 3. Task creator
    const taskCreatorId = ((task.createdBy as any)?._id || task.createdBy)?.toString();
    if (taskCreatorId && !recipientSet.has(taskCreatorId)) {
      recipientSet.add(taskCreatorId);
      notificationsToQueue.push({
        recipient: taskCreatorId,
        sender: userId,
        workspaceId,
        type: NotificationTypeEnum.GENERAL,
        title: `New comment on "${task.title}"`,
        message: `${authorName} commented on "${task.title}": "${displaySnippet}${snippetSuffix}"`,
        data: commonNotificationData,
      });
    }

    // 4. Task assignees
    if (Array.isArray(task.assignedTo)) {
      for (const assignee of task.assignedTo) {
        const assigneeId = ((assignee as any)?._id || assignee)?.toString();
        if (assigneeId && !recipientSet.has(assigneeId)) {
          recipientSet.add(assigneeId);
          notificationsToQueue.push({
            recipient: assigneeId,
            sender: userId,
            workspaceId,
            type: NotificationTypeEnum.GENERAL,
            title: `New comment on "${task.title}"`,
            message: `${authorName} commented: "${displaySnippet}${snippetSuffix}"`,
            data: commonNotificationData,
          });
        }
      }
    }

    // Insert Transactional Outbox Event inside the exact same transaction session
    await insertOutboxEvent(
      {
        eventType: OutboxEventType.COMMENT_CREATED,
        aggregateId: String(comment._id),
        workspaceId,
        payload: {
          commentId: String(comment._id),
          taskId: String(taskId),
          workspaceId: String(workspaceId),
          comment: {
            _id: comment._id,
            task: taskId,
            workspace: workspaceId,
            author: { _id: userId, name: authorName },
            parentId: comment.parentId,
            rootParentId: comment.rootParentId,
            createdAt: comment.createdAt,
          },
          notifications: notificationsToQueue,
        },
      },
      session
    );

    return comment;
  });

  // Populate author & mentions for client display
  await createdComment.populate("author", "_id name profilePicture email");
  await createdComment.populate("mentions", "_id name profilePicture email");

  // Trigger immediate outbox dispatch (non-blocking)
  triggerOutboxDispatchNow();

  return { comment: createdComment };
};

/**
 * 2. Fetch top-level comments for a task (Cursor & Offset Pagination)
 */
export const getTaskCommentsService = async (
  workspaceId: string,
  taskId: string,
  userId: string,
  query: GetCommentsQueryInput
) => {
  const { role } = await getMemberRoleInWorkspace(userId, workspaceId);
  roleGuard(role, [Permissions.TASK_READ]);

  // Verify task belongs to this workspace and user has project access
  await assertTaskProjectAccess(workspaceId, taskId, userId, role);

  const pageSize = Math.min(query.pageSize || 20, 50);
  const pageNumber = query.pageNumber || 1;
  const sortOrder = query.sortOrder === "asc" ? 1 : -1;

  const filter: Record<string, any> = {
    task: taskId,
    workspace: workspaceId,
  };

  // Top-level comments default to parentId: null
  if (query.parentId === undefined) {
    filter.parentId = null;
  } else if (query.parentId !== "all") {
    filter.parentId = query.parentId === "null" || !query.parentId ? null : query.parentId;
  }

  // O(1) Cursor Pagination
  if (query.cursor) {
    const decoded = decodeCursor(query.cursor);
    if (decoded && mongoose.isValidObjectId(decoded.id)) {
      const op = sortOrder === 1 ? "$gt" : "$lt";
      filter.$or = [
        { createdAt: { [op]: decoded.createdAt } },
        {
          createdAt: decoded.createdAt,
          _id: { [op]: new mongoose.Types.ObjectId(decoded.id) },
        },
      ];
    }
  }

  const skip = query.cursor ? 0 : (pageNumber - 1) * pageSize;

  const [comments, totalCount] = await Promise.all([
    CommentModel.find(filter)
      .sort({ createdAt: sortOrder, _id: sortOrder })
      .skip(skip)
      .limit(pageSize)
      .populate("author", "_id name profilePicture email")
      .populate("mentions", "_id name profilePicture email")
      .populate("reactions.users", "_id name profilePicture")
      .lean(),
    CommentModel.countDocuments(filter),
  ]);

  // Sanitize soft-deleted comments
  const sanitizedComments = comments.map((c) => {
    if (c.isDeleted) {
      return {
        ...c,
        content: "This comment has been deleted.",
        attachments: [],
      };
    }
    return c;
  });

  const hasMore = comments.length === pageSize;
  const nextCursor =
    hasMore && comments.length > 0
      ? encodeCursor(comments[comments.length - 1].createdAt, comments[comments.length - 1]._id)
      : null;

  return {
    comments: sanitizedComments,
    pagination: {
      totalCount,
      totalPages: Math.ceil(totalCount / pageSize),
      pageNumber,
      pageSize,
      hasMore,
      nextCursor,
    },
  };
};

/**
 * 3. Fetch replies for a specific parent comment
 */
export const getCommentRepliesService = async (
  workspaceId: string,
  commentId: string,
  userId: string,
  query: { pageNumber?: number; pageSize?: number; cursor?: string }
) => {
  const { role } = await getMemberRoleInWorkspace(userId, workspaceId);
  roleGuard(role, [Permissions.TASK_READ]);

  const parentComment = await CommentModel.findOne({
    _id: commentId,
    workspace: workspaceId,
  })
    .populate("author", "_id name profilePicture email")
    .populate("reactions.users", "_id name profilePicture");

  if (!parentComment) {
    throw new NotFoundException("Parent comment not found in this workspace");
  }

  await assertTaskProjectAccess(workspaceId, parentComment.task, userId, role);

  const pageSize = Math.min(query.pageSize || 20, 50);
  const pageNumber = query.pageNumber || 1;

  const filter: Record<string, any> = {
    workspace: workspaceId,
    task: parentComment.task,
    $or: [{ parentId: commentId }, { rootParentId: commentId }],
  };

  // Cursor pagination for replies (always chronological asc)
  if (query.cursor) {
    const decoded = decodeCursor(query.cursor);
    if (decoded && mongoose.isValidObjectId(decoded.id)) {
      filter.$or = [
        {
          parentId: commentId,
          createdAt: { $gt: decoded.createdAt },
        },
        {
          parentId: commentId,
          createdAt: decoded.createdAt,
          _id: { $gt: new mongoose.Types.ObjectId(decoded.id) },
        },
      ];
    }
  }

  const skip = query.cursor ? 0 : (pageNumber - 1) * pageSize;

  const [replies, totalCount] = await Promise.all([
    CommentModel.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .skip(skip)
      .limit(pageSize)
      .populate("author", "_id name profilePicture email")
      .populate("mentions", "_id name profilePicture email")
      .populate("reactions.users", "_id name profilePicture")
      .lean(),
    CommentModel.countDocuments(filter),
  ]);

  const sanitizedReplies = replies.map((r) => {
    if (r.isDeleted) {
      return {
        ...r,
        content: "This comment has been deleted.",
        attachments: [],
      };
    }
    return r;
  });

  const hasMore = replies.length === pageSize;
  const nextCursor =
    hasMore && replies.length > 0
      ? encodeCursor(replies[replies.length - 1].createdAt, replies[replies.length - 1]._id)
      : null;

  return {
    parentComment,
    replies: sanitizedReplies,
    pagination: {
      totalCount,
      totalPages: Math.ceil(totalCount / pageSize),
      pageNumber,
      pageSize,
      hasMore,
      nextCursor,
    },
  };
};

/**
 * 4. Update comment with Optimistic Concurrency Control (editVersion)
 */
export const updateCommentService = async (
  workspaceId: string,
  commentId: string,
  userId: string,
  data: { content: any; expectedEditVersion?: number }
) => {
  const { role } = await getMemberRoleInWorkspace(userId, workspaceId);
  roleGuard(role, [Permissions.TASK_UPDATE]);

  const comment = await CommentModel.findOne({
    _id: commentId,
    workspace: workspaceId,
  });

  if (!comment) {
    throw new NotFoundException("Comment not found in this workspace");
  }

  await assertTaskProjectAccess(workspaceId, comment.task, userId, role);

  if (comment.isDeleted) {
    throw new BadRequestException("Cannot edit a deleted comment");
  }

  // Only the original author can edit comment content
  if (comment.author.toString() !== userId.toString()) {
    throw new UnauthorizedException("You can only edit your own comments");
  }

  // Optimistic Concurrency Control: verify editVersion if supplied
  if (
    data.expectedEditVersion !== undefined &&
    comment.editVersion !== data.expectedEditVersion
  ) {
    throw new BadRequestException(
      "Conflict: Comment has been modified by another edit. Please refresh and try again."
    );
  }

  comment.content = data.content;
  comment.isEdited = true;
  comment.editedAt = new Date();
  comment.editVersion = (comment.editVersion || 1) + 1;
  await comment.save();

  await comment.populate("author", "_id name profilePicture email");
  await comment.populate("mentions", "_id name profilePicture email");
  await comment.populate("reactions.users", "_id name profilePicture");

  // Publish Outbox Event for real-time sync
  await insertOutboxEvent({
    eventType: OutboxEventType.COMMENT_UPDATED,
    aggregateId: String(comment._id),
    workspaceId,
    payload: {
      commentId: String(comment._id),
      taskId: String(comment.task),
      workspaceId,
      comment,
    },
  });
  triggerOutboxDispatchNow();

  return { comment };
};

/**
 * 5. Soft-delete comment preserving discussion tree integrity
 */
export const deleteCommentService = async (
  workspaceId: string,
  commentId: string,
  userId: string
) => {
  const { role } = await getMemberRoleInWorkspace(userId, workspaceId);

  const comment = await CommentModel.findOne({
    _id: commentId,
    workspace: workspaceId,
  });

  if (!comment) {
    throw new NotFoundException("Comment not found in this workspace");
  }

  await assertTaskProjectAccess(workspaceId, comment.task, userId, role);

  if (comment.isDeleted) {
    return { message: "Comment is already deleted" };
  }

  const isAuthor = comment.author.toString() === userId.toString();
  const isPrivileged = [
    WorkspaceRoles.OWNER,
    WorkspaceRoles.ADMIN,
    WorkspaceRoles.MANAGER,
  ].includes(role as any);

  if (!isAuthor && !isPrivileged) {
    throw new UnauthorizedException("You are not authorized to delete this comment");
  }

  // Consistent Soft Deletion with Transaction
  await runInTransaction(async (session) => {
    comment.isDeleted = true;
    comment.deletedAt = new Date();
    comment.deletedBy = new mongoose.Types.ObjectId(userId);
    comment.content = "This comment has been deleted.";
    comment.attachments = [];
    await comment.save({ session });

    // Decrement task comment count
    await TaskModel.findByIdAndUpdate(
      comment.task,
      { $inc: { commentCount: -1 } },
      { session }
    );

    // If it was a reply, decrement parent reply counts
    if (comment.parentId) {
      await CommentModel.findByIdAndUpdate(
        comment.parentId,
        { $inc: { directReplyCount: -1, replyCount: -1, totalReplyCount: -1 } },
        { session }
      );
    }

    if (
      comment.rootParentId &&
      comment.rootParentId.toString() !== comment.parentId?.toString()
    ) {
      await CommentModel.findByIdAndUpdate(
        comment.rootParentId,
        { $inc: { totalReplyCount: -1, replyCount: -1 } },
        { session }
      );
    }

    // Insert outbox event
    await insertOutboxEvent(
      {
        eventType: OutboxEventType.COMMENT_DELETED,
        aggregateId: String(comment._id),
        workspaceId,
        payload: {
          commentId: String(comment._id),
          taskId: String(comment.task),
          workspaceId,
        },
      },
      session
    );
  });

  triggerOutboxDispatchNow();

  return { message: "Comment deleted successfully" };
};

/**
 * 6. Idempotent Reaction APIs & Concurrency-Safe Operations
 */
export const addCommentReactionService = async (
  workspaceId: string,
  commentId: string,
  userId: string,
  emoji: string
) => {
  const { role } = await getMemberRoleInWorkspace(userId, workspaceId);
  roleGuard(role, [Permissions.TASK_READ]);

  const comment = await CommentModel.findOne({
    _id: commentId,
    workspace: workspaceId,
  });

  if (!comment) {
    throw new NotFoundException("Comment not found in this workspace");
  }

  await assertTaskProjectAccess(workspaceId, comment.task, userId, role);
  if (comment.isDeleted) {
    throw new BadRequestException("Cannot react to a deleted comment");
  }

  const userObjId = new mongoose.Types.ObjectId(userId);

  // 1. Upsert into CommentReaction collection (strictly idempotent via unique compound index)
  await CommentReactionModel.findOneAndUpdate(
    {
      commentId: comment._id,
      userId: userObjId,
      emoji,
    },
    {
      $setOnInsert: {
        commentId: comment._id,
        taskId: comment.task,
        workspaceId: new mongoose.Types.ObjectId(workspaceId),
        userId: userObjId,
        emoji,
      },
    },
    { upsert: true, new: true }
  );

  // 2. Synchronize embedded reactions array for backward compatibility
  const updatedComment = await CommentModel.findOneAndUpdate(
    {
      _id: commentId,
      workspace: workspaceId,
      "reactions.emoji": emoji,
    },
    {
      $addToSet: { "reactions.$.users": userObjId },
    },
    { new: true }
  );

  let finalComment = updatedComment;
  if (!updatedComment) {
    finalComment = await CommentModel.findOneAndUpdate(
      {
        _id: commentId,
        workspace: workspaceId,
      },
      {
        $push: { reactions: { emoji, users: [userObjId] } },
      },
      { new: true }
    );
  }

  await finalComment?.populate("reactions.users", "_id name profilePicture");

  // Publish outbox reaction event
  await insertOutboxEvent({
    eventType: OutboxEventType.COMMENT_REACTION,
    aggregateId: String(comment._id),
    workspaceId,
    payload: {
      commentId: String(comment._id),
      taskId: String(comment.task),
      workspaceId,
      emoji,
      action: "add",
      userId,
      reactions: finalComment?.reactions || [],
    },
  });
  triggerOutboxDispatchNow();

  return { reactions: finalComment?.reactions || [] };
};

export const removeCommentReactionService = async (
  workspaceId: string,
  commentId: string,
  userId: string,
  emoji: string
) => {
  const { role } = await getMemberRoleInWorkspace(userId, workspaceId);
  roleGuard(role, [Permissions.TASK_READ]);

  const comment = await CommentModel.findOne({
    _id: commentId,
    workspace: workspaceId,
  });

  if (!comment) {
    throw new NotFoundException("Comment not found in this workspace");
  }

  await assertTaskProjectAccess(workspaceId, comment.task, userId, role);

  const userObjId = new mongoose.Types.ObjectId(userId);

  // 1. Remove from CommentReaction collection
  await CommentReactionModel.deleteOne({
    commentId: comment._id,
    userId: userObjId,
    emoji,
  });

  // 2. Remove user from embedded reactions array
  let updatedComment = await CommentModel.findOneAndUpdate(
    {
      _id: commentId,
      workspace: workspaceId,
      "reactions.emoji": emoji,
    },
    {
      $pull: { "reactions.$.users": userObjId },
    },
    { new: true }
  );

  // Prune reaction entry if empty
  if (updatedComment && updatedComment.reactions.some((r) => r.emoji === emoji && r.users.length === 0)) {
    updatedComment =
      (await CommentModel.findOneAndUpdate(
        { _id: commentId, workspace: workspaceId },
        { $pull: { reactions: { users: { $size: 0 } } } },
        { new: true }
      )) || updatedComment;
  }

  await updatedComment?.populate("reactions.users", "_id name profilePicture");

  await insertOutboxEvent({
    eventType: OutboxEventType.COMMENT_REACTION,
    aggregateId: String(comment._id),
    workspaceId,
    payload: {
      commentId: String(comment._id),
      taskId: String(comment.task),
      workspaceId,
      emoji,
      action: "remove",
      userId,
      reactions: updatedComment?.reactions || [],
    },
  });
  triggerOutboxDispatchNow();

  return { reactions: updatedComment?.reactions || [] };
};

/**
 * Backward-compatible toggle reaction service
 */
export const toggleCommentReactionService = async (
  workspaceId: string,
  commentId: string,
  userId: string,
  emoji: string
) => {
  const userObjId = new mongoose.Types.ObjectId(userId);

  // Check if reaction already exists in CommentReaction collection
  const existingReaction = await CommentReactionModel.findOne({
    commentId: new mongoose.Types.ObjectId(commentId),
    userId: userObjId,
    emoji,
  });

  if (existingReaction) {
    return await removeCommentReactionService(workspaceId, commentId, userId, emoji);
  } else {
    return await addCommentReactionService(workspaceId, commentId, userId, emoji);
  }
};

/**
 * 7. Counter Reconciliation Utility
 * Recomputes task commentCount and comment reply counts from ground truth
 */
export const reconcileTaskCommentCounters = async (
  workspaceId: string,
  taskId: string,
  userId?: string
): Promise<{ commentCount: number }> => {
  if (!userId) {
    throw new UnauthorizedException("Unauthorized.");
  }

  const { role } = await getMemberRoleInWorkspace(userId, workspaceId);
  roleGuard(role, [Permissions.TASK_UPDATE, Permissions.WORKSPACE_MANAGE]);

  const taskExists = await TaskModel.exists({ _id: taskId, workspace: workspaceId });
  if (!taskExists) {
    throw new NotFoundException("Task not found in this workspace.");
  }

  const actualCommentCount = await CommentModel.countDocuments({
    task: taskId,
    workspace: workspaceId,
    isDeleted: false,
  });

  await TaskModel.findByIdAndUpdate(taskId, {
    commentCount: actualCommentCount,
  });

  // Reconcile parent comments using single aggregation + bulkWrite (avoids N+1 queries)
  const parents = await CommentModel.find({
    task: taskId,
    workspace: workspaceId,
    parentId: null,
  })
    .select("_id")
    .lean();

  if (parents.length > 0) {
    const parentIds = parents.map((p) => p._id);

    const [directCounts, totalCounts] = await Promise.all([
      CommentModel.aggregate([
        {
          $match: {
            parentId: { $in: parentIds },
            isDeleted: false,
          },
        },
        { $group: { _id: "$parentId", count: { $sum: 1 } } },
      ]),
      CommentModel.aggregate([
        {
          $match: {
            $or: [
              { parentId: { $in: parentIds } },
              { rootParentId: { $in: parentIds } },
            ],
            isDeleted: false,
          },
        },
        {
          $project: {
            rootId: { $ifNull: ["$rootParentId", "$parentId"] },
          },
        },
        { $group: { _id: "$rootId", count: { $sum: 1 } } },
      ]),
    ]);

    const directMap = new Map<string, number>(
      directCounts.map((d) => [String(d._id), Number(d.count)])
    );
    const totalMap = new Map<string, number>(
      totalCounts.map((t) => [String(t._id), Number(t.count)])
    );

    await CommentModel.bulkWrite(
      parentIds.map((pid) => {
        const directCount = directMap.get(String(pid)) ?? 0;
        const totalCount = totalMap.get(String(pid)) ?? 0;
        return {
          updateOne: {
            filter: { _id: pid },
            update: {
              $set: {
                directReplyCount: directCount,
                totalReplyCount: totalCount,
                replyCount: totalCount,
              },
            },
          },
        };
      })
    );
  }

  return { commentCount: actualCommentCount };
};
