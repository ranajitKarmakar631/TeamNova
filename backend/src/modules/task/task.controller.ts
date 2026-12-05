import { Request, Response } from "express";
import { asyncHandler } from "../../common/middlewares/asyncHandler.middleware";
import {
  createTaskSchema,
  getAllTasksQuerySchema,
  taskIdSchema,
  updateTaskSchema,
} from "./task.validation";
import { projectIdSchema } from "../project/project.validation";
import { workspaceIdSchema } from "../workspace/workspace.validation";
import { Permissions } from "../../common/enums/association.enum";
import { getMemberRoleInWorkspace } from "../member/member.service";
import { roleGuard } from "../../common/utils/roleGuard";
import {
  createTaskService,
  deleteTaskService,
  getAllTasksService,
  getTaskByIdService,
  updateTaskService,
} from "./task.service";
import { HTTPSTATUS } from "../../config/http.config";

export const createTaskController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?._id;

    const body = createTaskSchema.parse(req.body);
    const projectId = projectIdSchema.parse(req.params.projectId);
    const workspaceId = workspaceIdSchema.parse(req.params.workspaceId);

    const { role } = await getMemberRoleInWorkspace(userId, workspaceId);
    roleGuard(role, [Permissions.TASK_CREATE]);

    const { task } = await createTaskService(
      workspaceId,
      projectId,
      userId,
      body,
      role
    );

    return res.status(HTTPSTATUS.CREATED).json({
      message: "Task created successfully",
      task,
    });
  }
);

export const updateTaskController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?._id;

    const body = updateTaskSchema.parse(req.body);

    const taskId = taskIdSchema.parse(req.params.taskId || req.params.id);
    const projectId = projectIdSchema.parse(req.params.projectId);
    const workspaceId = workspaceIdSchema.parse(req.params.workspaceId);

    const { role } = await getMemberRoleInWorkspace(userId, workspaceId);
    roleGuard(role, [Permissions.TASK_UPDATE]);

    const { updatedTask } = await updateTaskService(
      workspaceId,
      projectId,
      taskId,
      userId,
      body,
      role
    );

    return res.status(HTTPSTATUS.OK).json({
      message: "Task updated successfully",
      task: updatedTask,
    });
  }
);

export const getAllTasksController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?._id;

    const workspaceId = workspaceIdSchema.parse(req.params.workspaceId);
    const parsedQuery = getAllTasksQuerySchema.parse(req.query);

    const filters = {
      projectId: parsedQuery.projectId || undefined,
      teamId: parsedQuery.teamId
        ? parsedQuery.teamId.split(",").filter(Boolean)
        : undefined,
      status: parsedQuery.status
        ? parsedQuery.status.split(",").filter(Boolean)
        : undefined,
      priority: parsedQuery.priority
        ? parsedQuery.priority.split(",").filter(Boolean)
        : undefined,
      assignedTo: parsedQuery.assignedTo
        ? parsedQuery.assignedTo.split(",").filter(Boolean)
        : undefined,
      keyword: parsedQuery.keyword || undefined,
      dueDate: parsedQuery.dueDate || undefined,
    };

    const pagination = {
      pageSize: parsedQuery.pageSize ?? 10,
      pageNumber: parsedQuery.pageNumber ?? 1,
    };

    const { role } = await getMemberRoleInWorkspace(userId, workspaceId);
    roleGuard(role, [Permissions.TASK_READ]);

    const result = await getAllTasksService(
      workspaceId,
      filters,
      pagination,
      userId?.toString(),
      role
    );

    return res.status(HTTPSTATUS.OK).json({
      message: "All tasks fetched successfully",
      ...result,
    });
  }
);

export const getTaskByIdController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?._id;

    const taskId = taskIdSchema.parse(req.params.taskId || req.params.id);
    const projectId = projectIdSchema.parse(req.params.projectId);
    const workspaceId = workspaceIdSchema.parse(req.params.workspaceId);

    const { role } = await getMemberRoleInWorkspace(userId, workspaceId);
    roleGuard(role, [Permissions.TASK_READ]);

    const task = await getTaskByIdService(
      workspaceId,
      projectId,
      taskId,
      userId?.toString(),
      role
    );

    return res.status(HTTPSTATUS.OK).json({
      message: "Task fetched successfully",
      task,
    });
  }
);

export const deleteTaskController = asyncHandler(
  async (req: Request, res: Response) => {
    const userId = req.user?._id;

    const taskId = taskIdSchema.parse(req.params.taskId || req.params.id);
    const workspaceId = workspaceIdSchema.parse(req.params.workspaceId);

    const { role } = await getMemberRoleInWorkspace(userId, workspaceId);

    await deleteTaskService(workspaceId, taskId, userId?.toString(), role);

    return res.status(HTTPSTATUS.OK).json({
      message: "Task deleted successfully",
    });
  }
);
