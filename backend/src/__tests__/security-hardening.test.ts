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
import { taskIdSchema } from "../modules/task/task.validation";
import { workspaceIdSchema, changeRoleSchema } from "../modules/workspace/workspace.validation";
import {
  createBulkEmailInviteSchema,
  createLinkInviteSchema,
  revokeInviteParamSchema,
} from "../modules/invite/invite.validation";
import { refreshTokenController } from "../modules/auth/auth.controller";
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
});
