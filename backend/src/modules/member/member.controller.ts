import { Request, Response } from "express";
import mongoose from "mongoose";
import { asyncHandler } from "../../common/middlewares/asyncHandler.middleware";
import { z } from "zod";
import { HTTPSTATUS } from "../../config/http.config";
import {
  getMemberDetailsInWorkspaceService,
  joinWorkspaceByInviteService,
} from "./member.service";
import { sendEmail } from "../../config/sendMail";

export const joinWorkspaceController = asyncHandler(
  async (req: Request, res: Response) => {
    const inviteCode = z.string().parse(req.params.inviteCode);
    const userId = req.user?._id;
    

    const { workspaceId, role } = await joinWorkspaceByInviteService(
      userId,
      inviteCode
    );

    return res.status(HTTPSTATUS.OK).json({
      message: "Successfully joined the workspace",
      workspaceId,
      role,
    });
  }
);

const objectIdParamSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.isValidObjectId(val), {
    message: "Invalid ID format",
  });

export const getMemberDetailsController = asyncHandler(
  async (req: Request, res: Response) => {
    const workspaceId = objectIdParamSchema.parse(req.params.workspaceId);
    const memberId = objectIdParamSchema.parse(req.params.memberId);
    const currentUserId = req.user?._id?.toString()!;

    const details = await getMemberDetailsInWorkspaceService(
      currentUserId,
      workspaceId,
      memberId
    );

    return res.status(HTTPSTATUS.OK).json({
      message: "Member details retrieved successfully",
      ...details,
    });
  }
);
