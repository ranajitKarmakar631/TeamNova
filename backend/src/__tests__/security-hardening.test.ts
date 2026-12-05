import test, { describe } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  attachmentSchema as commentAttachmentSchema,
  commentIdSchema,
} from "../modules/comment/comment.validation";
import {
  actionItemIdSchema,
  calendarMeetingsQuerySchema,
  meetingIdSchema,
  resolveAudienceSchema,
  topicIdSchema,
  createTopicSchema,
} from "../modules/meeting/meeting.validation";
import { MeetingAudience } from "../modules/meeting/meeting.enum";
import { projectIdSchema, teamIdParamSchema } from "../modules/project/project.validation";
import { taskIdSchema, getAllTasksQuerySchema } from "../modules/task/task.validation";
import { workspaceIdSchema, changeRoleSchema } from "../modules/workspace/workspace.validation";
import {
  createBulkEmailInviteSchema,
  createLinkInviteSchema,
  revokeInviteParamSchema,
} from "../modules/invite/invite.validation";
import { refreshTokenController } from "../modules/auth/auth.controller";
import { verifyUserService } from "../modules/auth/auth.service";
import AccountModel from "../modules/auth/account.model";
import UserModel from "../modules/user/user.model";
import MemberModel from "../modules/member/member.model";
import ProjectModel from "../modules/project/project.model";
import WorkspaceModel from "../modules/workspace/workspace.model";
import AssociationModel from "../modules/association/association.model";
import { assignMemberToScopeService } from "../modules/association/association.service";
import { AssociationRoles, AssociationScope, WorkspaceRoles } from "../common/enums/association.enum";
import { UnauthorizedException } from "../common/utils/appError";

describe("Security Hardening & Input Validation Suite", () => {
  const validId = new mongoose.Types.ObjectId().toString();

  test("ObjectId schemas reject malformed IDs and accept valid 24-hex ObjectIds", () => {
    const invalidIds = ["", "not-an-id", "12345", "../../../etc/passwd"];
    const schemas = [
      commentIdSchema,
      meetingIdSchema,
      topicIdSchema,
      actionItemIdSchema,
      projectIdSchema,
      teamIdParamSchema,
      taskIdSchema,
      workspaceIdSchema,
    ];

    for (const schema of schemas) {
      assert.equal(schema.safeParse(validId).success, true);
      for (const bad of invalidIds) {
        assert.equal(schema.safeParse(bad).success, false);
      }
    }

    assert.equal(
      changeRoleSchema.safeParse({ roleId: "bad", memberId: validId }).success,
      false
    );
    assert.equal(
      changeRoleSchema.safeParse({ roleId: validId, memberId: validId }).success,
      true
    );
    assert.equal(
      createLinkInviteSchema.safeParse({ workspaceId: "bad" }).success,
      false
    );
    assert.equal(
      revokeInviteParamSchema.safeParse({
        workspaceId: validId,
        invitationId: "bad",
      }).success,
      false
    );
  });

  test("Attachment URL validation rejects javascript: and data: URIs", () => {
    assert.equal(
      commentAttachmentSchema.safeParse({
        name: "xss.html",
        url: "javascript:alert(1)",
      }).success,
      false
    );
    assert.equal(
      commentAttachmentSchema.safeParse({
        name: "payload.html",
        url: "data:text/html,<script>alert(1)</script>",
      }).success,
      false
    );
    assert.equal(
      commentAttachmentSchema.safeParse({
        name: "spec.pdf",
        url: "https://cdn.tasknova.app/files/spec.pdf",
      }).success,
      true
    );

    assert.equal(
      createTopicSchema.safeParse({
        title: "Agenda item",
        attachments: [{ name: "bad", url: "javascript:void(0)" }],
      }).success,
      false
    );
  });

  test("Meeting calendar & audience schemas validate inputs cleanly", () => {
    assert.equal(
      calendarMeetingsQuerySchema.safeParse({
        start: "2026-12-01T00:00:00.000Z",
        end: "2026-12-31T23:59:59.000Z",
        filterType: "my-meetings",
      }).success,
      true
    );

    assert.equal(
      resolveAudienceSchema.safeParse({
        audience: MeetingAudience.WORKSPACE,
      }).success,
      true
    );

    assert.equal(
      resolveAudienceSchema.safeParse({
        audience: "INVALID_AUDIENCE",
      }).success,
      false
    );
  });

  test("createBulkEmailInviteSchema validates email arrays and rejects empty/oversized/invalid batches", () => {
    assert.equal(
      createBulkEmailInviteSchema.safeParse({
        workspaceId: validId,
        emails: ["a@acme.com", "b@acme.com"],
        role: "EMPLOYEE",
        expiresInDays: 7,
      }).success,
      true
    );

    assert.equal(
      createBulkEmailInviteSchema.safeParse({
        workspaceId: validId,
        emails: [],
      }).success,
      false
    );

    assert.equal(
      createBulkEmailInviteSchema.safeParse({
        workspaceId: validId,
        emails: ["valid@acme.com", "not-an-email"],
      }).success,
      false
    );
  });

  test("refreshTokenController rejects non-string refreshToken payloads with UnauthorizedException", async () => {
    const errors: unknown[] = [];
    const req = {
      cookies: {},
      body: { refreshToken: { $ne: null } },
      headers: {},
      get: () => undefined,
      ip: "127.0.0.1",
    } as any;
    const res = {} as any;

    await refreshTokenController(req, res, (err?: unknown) => {
      if (err) errors.push(err);
    });

    assert.equal(errors.length, 1);
    assert.ok(errors[0] instanceof UnauthorizedException);
  });

  test("CRIT-01: verifyUserService rejects incorrect passwords and accepts valid passwords", async () => {
    const origAccountFindOne = AccountModel.findOne;
    const origUserFindOne = UserModel.findOne;

    try {
      (AccountModel as any).findOne = async () => ({ _id: "acc-1" });
      (UserModel as any).findOne = () => ({
        select: async () => ({
          _id: validId,
          email: "user@example.com",
          isActive: true,
          comparePassword: async (pw: string) => pw === "CorrectPass123!",
        }),
      });

      await assert.rejects(
        () => verifyUserService({ email: "user@example.com", password: "WrongPassword" }),
        (err: unknown) =>
          err instanceof UnauthorizedException &&
          err.message === "Invalid email or password"
      );

      const user = await verifyUserService({
        email: "user@example.com",
        password: "CorrectPass123!",
      });
      assert.equal(user.email, "user@example.com");
    } finally {
      (AccountModel as any).findOne = origAccountFindOne;
      (UserModel as any).findOne = origUserFindOne;
    }
  });

  test("HIGH-01: assignMemberToScopeService blocks EMPLOYEE self-assignment into unauthorized project", async () => {
    const origWorkspaceFindById = WorkspaceModel.findById;
    const origWorkspaceExists = WorkspaceModel.exists;
    const origProjectFindOne = ProjectModel.findOne;
    const origMemberFindOne = MemberModel.findOne;
    const origAssocFindOne = AssociationModel.findOne;
    const creatorId = new mongoose.Types.ObjectId().toString();
    const employeeUserId = new mongoose.Types.ObjectId().toString();
    const projectId = new mongoose.Types.ObjectId().toString();

    try {
      (WorkspaceModel as any).findById = () => {
        const ws = { _id: validId, name: "Test WS" };
        return Object.assign(Promise.resolve(ws), { lean: async () => ws });
      };
      (WorkspaceModel as any).exists = async () => ({ _id: validId });
      (ProjectModel as any).findOne = () => {
        const doc = { _id: projectId, workspace: validId, createdBy: creatorId, teams: [] };
        return Object.assign(Promise.resolve(doc), { lean: async () => doc });
      };
      (MemberModel as any).findOne = () => {
        const doc = {
          _id: new mongoose.Types.ObjectId(),
          userId: employeeUserId,
          workspaceId: validId,
          role: { name: WorkspaceRoles.EMPLOYEE },
        };
        const p = Promise.resolve(doc);
        const queryObj: any = {
          then: p.then.bind(p),
          catch: p.catch.bind(p),
          finally: p.finally.bind(p),
          lean: async () => doc,
          populate: () => queryObj,
        };
        return queryObj;
      };
      (AssociationModel as any).findOne = () =>
        Object.assign(Promise.resolve(null), { lean: async () => null });

      await assert.rejects(
        () =>
          assignMemberToScopeService(employeeUserId, {
            workspaceId: validId,
            scopeType: AssociationScope.PROJECT,
            scopeId: projectId,
            userId: employeeUserId,
            role: AssociationRoles.MEMBER,
          }),
        (err: unknown) => err instanceof UnauthorizedException
      );
    } finally {
      (WorkspaceModel as any).findById = origWorkspaceFindById;
      (WorkspaceModel as any).exists = origWorkspaceExists;
      (ProjectModel as any).findOne = origProjectFindOne;
      (MemberModel as any).findOne = origMemberFindOne;
      (AssociationModel as any).findOne = origAssocFindOne;
    }
  });

  test("MED-02: getAllTasksQuerySchema rejects NoSQL operator objects and accepts valid CSV filters", () => {
    assert.equal(
      getAllTasksQuerySchema.safeParse({
        status: { $ne: "DONE" },
      }).success,
      false
    );
    assert.equal(
      getAllTasksQuerySchema.safeParse({
        projectId: "not-an-object-id",
      }).success,
      false
    );
    assert.equal(
      getAllTasksQuerySchema.safeParse({
        projectId: validId,
        status: "TODO,IN_PROGRESS",
        pageSize: "20",
        pageNumber: "1",
      }).success,
      true
    );
  });
});
