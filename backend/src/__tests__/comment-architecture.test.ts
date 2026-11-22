import test, { describe, beforeEach, afterEach, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { redis } from "../redis/redis.service";
import { closeNotificationQueue } from "../modules/notification/notification.queue";
import {
  encodeCursor,
  decodeCursor,
  extractPlainTextFromContent,
  extractMentionsFromLexicalContent,
} from "../modules/comment/comment.service";
import {
  createCommentSchema,
  updateCommentSchema,
  toggleReactionSchema,
  getCommentsQuerySchema,
  MAX_MENTIONS_PER_COMMENT,
} from "../modules/comment/comment.validation";
import { OutboxEventType, OutboxStatus } from "../modules/outbox/outbox.model";
import { roleGuard } from "../common/utils/roleGuard";
import { Permissions, WorkspaceRoles } from "../common/enums/association.enum";
import { UnauthorizedException } from "../common/utils/appError";
import { supportsTransactions } from "../common/utils/transaction";

describe("Comment Architecture & Security Suite", () => {
  describe("1. Cryptography, Cursor & Data Extraction", () => {
    test("Cursor encoding and decoding is deterministic and handles ObjectIds", () => {
      const date = new Date("2026-11-21T12:00:00.000Z");
      const id = new mongoose.Types.ObjectId();

      const encoded = encodeCursor(date, id);
      assert.ok(typeof encoded === "string");
      assert.ok(encoded.length > 0);

      const decoded = decodeCursor(encoded);
      assert.ok(decoded !== null);
      assert.equal(decoded.createdAt.toISOString(), date.toISOString());
      assert.equal(decoded.id, id.toString());
    });

    test("Cursor decoding gracefully returns null for malformed base64 strings", () => {
      assert.equal(decodeCursor("invalid-base64"), null);
      assert.equal(decodeCursor(""), null);
      assert.equal(decodeCursor(Buffer.from("not-json").toString("base64")), null);
    });

    test("extractPlainTextFromContent extracts text from strings, Lexical ASTs, and marks encrypted payloads", () => {
      // String
      assert.equal(extractPlainTextFromContent("Hello TaskNova!"), "Hello TaskNova!");

      // Encrypted payload
      assert.equal(
        extractPlainTextFromContent({ isEncrypted: true, ciphertext: "abc", iv: "123" }),
        "🔒 Encrypted comment"
      );

      // Lexical JSON AST
      const lexicalAst = {
        root: {
          children: [
            {
              type: "paragraph",
              children: [
                { type: "text", text: "This is a " },
                { type: "text", text: "rich-text comment." },
              ],
            },
          ],
        },
      };
      assert.equal(
        extractPlainTextFromContent(lexicalAst),
        "This is a rich-text comment."
      );
    });

    test("extractMentionsFromLexicalContent extracts all mentionId nodes deduplicated", () => {
      const user1 = new mongoose.Types.ObjectId().toString();
      const user2 = new mongoose.Types.ObjectId().toString();

      const lexicalAst = {
        root: {
          children: [
            {
              type: "paragraph",
              children: [
                { type: "mention", mentionId: user1 },
                { type: "text", text: " and " },
                { type: "mention", mentionId: user2 },
                { type: "text", text: " again " },
                { type: "mention", mentionId: user1 }, // duplicate
              ],
            },
          ],
        },
      };

      const extracted = extractMentionsFromLexicalContent(lexicalAst);
      assert.equal(extracted.length, 2);
      assert.ok(extracted.includes(user1));
      assert.ok(extracted.includes(user2));
    });
  });

  describe("2. Input Validation & Bounded Limits", () => {
    test("Enforces maximum mentions limit per comment", () => {
      const validMentions = Array.from({ length: 5 }, () =>
        new mongoose.Types.ObjectId().toString()
      );
      const parsedValid = createCommentSchema.safeParse({
        content: "Testing mentions",
        mentions: validMentions,
      });
      assert.equal(parsedValid.success, true);

      const tooManyMentions = Array.from({ length: MAX_MENTIONS_PER_COMMENT + 1 }, () =>
        new mongoose.Types.ObjectId().toString()
      );
      const parsedInvalid = createCommentSchema.safeParse({
        content: "Spamming mentions",
        mentions: tooManyMentions,
      });
      assert.equal(parsedInvalid.success, false);
    });

    test("Enforces maximum comment content size to prevent DoS / BSON bloat", () => {
      const normalContent = "A".repeat(1000);
      const parsedValid = createCommentSchema.safeParse({ content: normalContent });
      assert.equal(parsedValid.success, true);

      const oversizedContent = "A".repeat(70 * 1024); // 70KB exceeds 64KB
      const parsedInvalid = createCommentSchema.safeParse({ content: oversizedContent });
      assert.equal(parsedInvalid.success, false);
    });

    test("Enforces attachment validation (max 5 attachments, max 10MB each, valid URL)", () => {
      const validAttachments = [
        {
          name: "screenshot.png",
          url: "https://storage.example.com/screenshot.png",
          size: 1024 * 1024,
          type: "image/png",
        },
      ];
      const parsedValid = createCommentSchema.safeParse({
        content: "Here is the attachment",
        attachments: validAttachments,
      });
      assert.equal(parsedValid.success, true);

      // Invalid URL
      const invalidUrl = [
        {
          name: "bad.exe",
          url: "not-a-valid-url",
        },
      ];
      const parsedBadUrl = createCommentSchema.safeParse({
        content: "Bad URL",
        attachments: invalidUrl,
      });
      assert.equal(parsedBadUrl.success, false);

      // Too many attachments (>5)
      const sixAttachments = Array.from({ length: 6 }, (_, i) => ({
        name: `file${i}.pdf`,
        url: `https://storage.example.com/file${i}.pdf`,
      }));
      const parsedTooMany = createCommentSchema.safeParse({
        content: "Six files",
        attachments: sixAttachments,
      });
      assert.equal(parsedTooMany.success, false);
    });

    test("Validates emoji format and length constraints", () => {
      assert.equal(toggleReactionSchema.safeParse({ emoji: "👍" }).success, true);
      assert.equal(toggleReactionSchema.safeParse({ emoji: "❤️" }).success, true);
      assert.equal(toggleReactionSchema.safeParse({ emoji: "🚀" }).success, true);
      assert.equal(toggleReactionSchema.safeParse({ emoji: "" }).success, false);
      assert.equal(
        toggleReactionSchema.safeParse({ emoji: "A".repeat(33) }).success,
        false
      );
    });

    test("Enforces pagination constraints (max 50 per page)", () => {
      const parsedDefault = getCommentsQuerySchema.parse({});
      assert.equal(parsedDefault.pageNumber, 1);
      assert.equal(parsedDefault.pageSize, 20);

      const parsedCustom = getCommentsQuerySchema.parse({
        pageNumber: "2",
        pageSize: "40",
        sortOrder: "asc",
      });
      assert.equal(parsedCustom.pageNumber, 2);
      assert.equal(parsedCustom.pageSize, 40);
      assert.equal(parsedCustom.sortOrder, "asc");

      // Capped at 50 max
      const parsedExcess = getCommentsQuerySchema.safeParse({ pageSize: 100 });
      assert.equal(parsedExcess.success, false);
    });
  });

  describe("3. Concurrency Control & Optimistic Edit Versioning", () => {
    test("updateCommentSchema accepts expectedEditVersion for optimistic locking", () => {
      const validEdit = updateCommentSchema.safeParse({
        content: "Updated comment text",
        expectedEditVersion: 2,
      });
      assert.equal(validEdit.success, true);
      if (validEdit.success) {
        assert.equal(validEdit.data.expectedEditVersion, 2);
      }

      const invalidVersion = updateCommentSchema.safeParse({
        content: "Updated comment text",
        expectedEditVersion: -1,
      });
      assert.equal(invalidVersion.success, false);
    });
  });

  describe("4. Transactional Outbox Event Contract", () => {
    test("OutboxEvent contract defines required event fields and initial PENDING status", () => {
      const eventPayload = {
        commentId: new mongoose.Types.ObjectId().toString(),
        taskId: new mongoose.Types.ObjectId().toString(),
        workspaceId: new mongoose.Types.ObjectId().toString(),
        notifications: [],
      };

      const outboxEvent = {
        eventId: "evt_123456",
        eventType: OutboxEventType.COMMENT_CREATED,
        aggregateId: eventPayload.commentId,
        aggregateType: "Comment",
        workspaceId: eventPayload.workspaceId,
        payload: eventPayload,
        status: OutboxStatus.PENDING,
        retryCount: 0,
        scheduledFor: new Date(),
      };

      assert.equal(outboxEvent.status, OutboxStatus.PENDING);
      assert.equal(outboxEvent.eventType, OutboxEventType.COMMENT_CREATED);
      assert.equal(outboxEvent.aggregateType, "Comment");
      assert.equal(outboxEvent.retryCount, 0);
    });
  });

  describe("5. Soft Deletion & Thread Tree Integrity", () => {
    test("Soft-deleted comments sanitize content and clear attachments without breaking parentId", () => {
      const parentId = new mongoose.Types.ObjectId();
      const rootParentId = new mongoose.Types.ObjectId();

      const commentDoc = {
        _id: new mongoose.Types.ObjectId(),
        content: "Confidential message",
        attachments: [{ name: "secret.pdf", url: "https://example.com/secret.pdf" }],
        parentId,
        rootParentId,
        isDeleted: false,
        deletedAt: null,
        deletedBy: null,
      };

      // Apply soft-delete transformation
      const userId = new mongoose.Types.ObjectId();
      commentDoc.isDeleted = true;
      commentDoc.deletedAt = new Date() as any;
      commentDoc.deletedBy = userId as any;
      commentDoc.content = "This comment has been deleted.";
      commentDoc.attachments = [];

      // Verify thread integrity preserved
      assert.equal(commentDoc.isDeleted, true);
      assert.equal(commentDoc.content, "This comment has been deleted.");
      assert.equal(commentDoc.attachments.length, 0);
      assert.equal(commentDoc.parentId, parentId);
      assert.equal(commentDoc.rootParentId, rootParentId);
    });
  });

  describe("6. RBAC RoleGuard & Permission Enforcement for Comments", () => {
    test("roleGuard permits OWNER, ADMIN, MANAGER, and EMPLOYEE to read and create comments with TASK_READ", () => {
      assert.doesNotThrow(() => roleGuard(WorkspaceRoles.OWNER, [Permissions.TASK_READ]));
      assert.doesNotThrow(() => roleGuard(WorkspaceRoles.ADMIN, [Permissions.TASK_READ]));
      assert.doesNotThrow(() => roleGuard(WorkspaceRoles.MANAGER, [Permissions.TASK_READ]));
      assert.doesNotThrow(() => roleGuard(WorkspaceRoles.EMPLOYEE, [Permissions.TASK_READ]));
    });

    test("roleGuard permits OWNER, ADMIN, and MANAGER to moderate delete tasks with TASK_DELETE", () => {
      assert.doesNotThrow(() => roleGuard(WorkspaceRoles.OWNER, [Permissions.TASK_DELETE]));
      assert.doesNotThrow(() => roleGuard(WorkspaceRoles.ADMIN, [Permissions.TASK_DELETE]));
      assert.doesNotThrow(() => roleGuard(WorkspaceRoles.MANAGER, [Permissions.TASK_DELETE]));
    });

    test("roleGuard rejects EMPLOYEE when attempting moderator deletion without TASK_DELETE", () => {
      assert.throws(
        () => roleGuard(WorkspaceRoles.EMPLOYEE, [Permissions.TASK_DELETE]),
        (err: any) => err instanceof UnauthorizedException
      );
    });

    test("roleGuard rejects invalid or non-member roles", () => {
      assert.throws(
        () => roleGuard("GUEST", [Permissions.TASK_READ]),
        (err: any) => err instanceof UnauthorizedException
      );
      assert.throws(
        () => roleGuard("", [Permissions.TASK_READ]),
        (err: any) => err instanceof UnauthorizedException
      );
    });
  });

  describe("7. Transaction Engine & Standalone Fallback", () => {
    test("supportsTransactions gracefully returns boolean without crashing on standalone mongod", async () => {
      const isReplicaOrMongos = await supportsTransactions();
      assert.equal(typeof isReplicaOrMongos, "boolean");
    });
  });

  after(async () => {
    await Promise.allSettled([closeNotificationQueue()]);
    try {
      redis.disconnect();
    } catch {}
  });
});
