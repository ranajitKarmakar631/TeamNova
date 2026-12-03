import test, { describe } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  createNoteSchema,
  createReminderSchema,
  createTodoSchema,
  objectIdSchema,
  updateNoteSchema,
  updateReminderSchema,
  updateTodoSchema,
} from "../modules/personal/personal.validation";
import { calculateNextReminderOccurrence } from "../modules/personal/personal.service";

describe("Personal Workspace Unit & Validation Suite", () => {
  describe("1. ID Validation", () => {
    test("objectIdSchema validates valid 24-hex Mongo ObjectIds", () => {
      const validId = new mongoose.Types.ObjectId().toString();
      assert.equal(objectIdSchema.parse(validId), validId);
    });

    test("objectIdSchema rejects invalid IDs", () => {
      assert.throws(() => objectIdSchema.parse("invalid-id"));
      assert.throws(() => objectIdSchema.parse(""));
      assert.throws(() => objectIdSchema.parse("12345"));
    });
  });

  describe("2. Personal To-Do Validation", () => {
    test("createTodoSchema parses valid todo and sets defaults", () => {
      const parsed = createTodoSchema.parse({
        title: "  Buy groceries  ",
      });

      assert.equal(parsed.title, "Buy groceries");
      assert.equal(parsed.category, "My Tasks");
      assert.equal(parsed.starred, false);
      assert.equal(parsed.details, "");
    });

    test("createTodoSchema validates category enum", () => {
      const validCategories = ["My Tasks", "Errands", "Learning", "Finance"] as const;
      for (const cat of validCategories) {
        const parsed = createTodoSchema.parse({ title: "Task", category: cat });
        assert.equal(parsed.category, cat);
      }

      assert.throws(() =>
        createTodoSchema.parse({ title: "Task", category: "InvalidCategory" })
      );
    });

    test("createTodoSchema validates dueDate format", () => {
      const validDate = createTodoSchema.parse({
        title: "Task with date",
        dueDate: "2026-11-22T10:00:00.000Z",
      });
      assert.equal(validDate.dueDate, "2026-11-22T10:00:00.000Z");

      assert.throws(() =>
        createTodoSchema.parse({
          title: "Invalid date task",
          dueDate: "not-a-date",
        })
      );
    });

    test("updateTodoSchema accepts partial updates", () => {
      const parsed = updateTodoSchema.parse({
        completed: true,
        starred: true,
      });

      assert.equal(parsed.completed, true);
      assert.equal(parsed.starred, true);
      assert.equal(parsed.title, undefined);
    });
  });

  describe("3. Personal Note Validation", () => {
    test("createNoteSchema sets default values", () => {
      const parsed = createNoteSchema.parse({});
      assert.equal(parsed.title, "Untitled Note");
      assert.equal(parsed.body, "");
      assert.equal(parsed.color, "white");
      assert.equal(parsed.pinned, false);
      assert.equal(parsed.label, "Personal");
      assert.deepEqual(parsed.checklist, []);
    });

    test("createNoteSchema validates colors", () => {
      const colors = ["white", "amber", "emerald", "sky", "violet", "rose"] as const;
      for (const color of colors) {
        const parsed = createNoteSchema.parse({ color });
        assert.equal(parsed.color, color);
      }

      assert.throws(() => createNoteSchema.parse({ color: "neon-pink" }));
    });

    test("createNoteSchema validates checklists and attachments", () => {
      const parsed = createNoteSchema.parse({
        title: "Packing List",
        isChecklist: true,
        checklist: [
          { text: "Passport", done: true },
          { text: "Toothbrush", done: false },
        ],
        attachment: {
          name: "tickets.pdf",
          url: "https://example.com/tickets.pdf",
          size: "1.2 MB",
          mimeType: "application/pdf",
        },
      });

      assert.equal(parsed.isChecklist, true);
      assert.equal(parsed.checklist?.length, 2);
      assert.equal(parsed.checklist?.[0].done, true);
      assert.equal(parsed.attachment?.name, "tickets.pdf");
    });
  });

  describe("4. Personal Reminder Validation & Recurrence", () => {
    test("createReminderSchema validates required fields and recurrences", () => {
      const valid = createReminderSchema.parse({
        title: "Team Standup",
        remindAt: "2026-11-25T09:00:00.000Z",
        recurrence: "Daily",
      });

      assert.equal(valid.title, "Team Standup");
      assert.equal(valid.recurrence, "Daily");
      assert.equal(valid.important, false);

      assert.throws(() =>
        createReminderSchema.parse({
          title: "Missing date",
        })
      );

      assert.throws(() =>
        createReminderSchema.parse({
          title: "Bad recurrence",
          remindAt: "2026-11-25T09:00:00.000Z",
          recurrence: "Hourly",
        })
      );
    });

    test("Recurrence advancement advances Daily, Weekly, Monthly past current time", () => {
      const now = new Date("2026-11-22T10:00:00.000Z");

      // Daily recurrence from 2 days ago
      const pastDaily = new Date("2026-11-20T10:00:00.000Z");
      const nextDaily = calculateNextReminderOccurrence(pastDaily, "Daily", now);
      assert.ok(nextDaily.getTime() > now.getTime());
      assert.equal(nextDaily.toISOString(), "2026-11-23T10:00:00.000Z");

      // Weekly recurrence
      const pastWeekly = new Date("2026-11-15T10:00:00.000Z");
      const nextWeekly = calculateNextReminderOccurrence(pastWeekly, "Weekly", now);
      assert.ok(nextWeekly.getTime() > now.getTime());
      assert.equal(nextWeekly.toISOString(), "2026-11-29T10:00:00.000Z");

      // Monthly recurrence
      const pastMonthly = new Date("2026-10-22T10:00:00.000Z");
      const nextMonthly = calculateNextReminderOccurrence(pastMonthly, "Monthly", now);
      assert.ok(nextMonthly.getTime() > now.getTime());
      assert.equal(nextMonthly.getMonth(), 11); // December (0-indexed 11)
      assert.equal(nextMonthly.getDate(), 22);
    });

    test("Monthly recurrence preserves month-end day (Jan 31 -> Feb 28 -> Mar 31) without drifting", () => {
      const jan31 = new Date("2026-01-31T10:00:00.000Z");
      // Advance to Feb (non-leap year 2026)
      const feb = calculateNextReminderOccurrence(
        jan31,
        "Monthly",
        new Date("2026-01-31T12:00:00.000Z")
      );
      assert.equal(feb.getMonth(), 1); // Feb
      assert.equal(feb.getDate(), 28);

      // Advance from Feb to Mar
      const mar = calculateNextReminderOccurrence(
        feb,
        "Monthly",
        new Date("2026-02-28T12:00:00.000Z")
      );
      assert.equal(mar.getMonth(), 2); // Mar
      assert.equal(mar.getDate(), 28); // Clamped if feb had 28, or if starting from original Jan 31

      // Advance Jan 31 past Feb into March
      const marFromJan = calculateNextReminderOccurrence(
        jan31,
        "Monthly",
        new Date("2026-02-28T23:59:59.000Z")
      );
      assert.equal(marFromJan.getMonth(), 2); // Mar
      assert.equal(marFromJan.getDate(), 31); // Preserves 31!
    });
  });
});
