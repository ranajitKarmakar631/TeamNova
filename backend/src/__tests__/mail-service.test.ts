import test from "node:test";
import assert from "node:assert/strict";
import {
  computeNextMailRetryAt,
  escapeHtml,
  isPermanentMailError,
  MailOutboxStatus,
  normalizeMailInput,
  renderMailTemplate,
  sanitizeEmailUrl,
  sanitizeHeaderValue,
  toMailJobId,
} from "../modules/mail";

test("Mail Service Suite", async (t) => {
  await t.test("sanitizeHeaderValue strips CR/LF to prevent header injection", () => {
    assert.equal(
      sanitizeHeaderValue("Hello\r\nBcc: evil@attacker.com"),
      "Hello Bcc: evil@attacker.com"
    );
    assert.equal(sanitizeHeaderValue("Line1\nLine2"), "Line1 Line2");
  });

  await t.test("toMailJobId produces deterministic BullMQ-safe IDs without colons", () => {
    const id1 = toMailJobId("invite:workspace:12345");
    const id2 = toMailJobId("invite:workspace:12345");
    const id3 = toMailJobId("invite:workspace:99999");

    assert.equal(id1, id2);
    assert.notEqual(id1, id3);
    assert.equal(id1.includes(":"), false);
    assert.ok(id1.startsWith("mail_"));
  });

  await t.test("normalizeMailInput deduplicates recipients, normalizes case, and strips HTML for text fallback", () => {
    const normalized = normalizeMailInput({
      to: ["Alice@Example.com", "alice@example.com", " bob@example.com "],
      cc: ["Carol@Example.com"],
      subject: "Quarterly\r\nUpdate",
      html: "<h1>Hello</h1><p>World</p>",
      idempotencyKey: "digest:2026-12",
    });

    assert.deepEqual(normalized.to, ["alice@example.com", "bob@example.com"]);
    assert.deepEqual(normalized.cc, ["carol@example.com"]);
    assert.equal(normalized.subject, "Quarterly Update");
    assert.equal(normalized.text, "Hello World");
    assert.equal(normalized.priority, "normal");
    assert.equal(normalized.idempotencyKey, "digest:2026-12");
  });

  await t.test("normalizeMailInput rejects invalid emails, empty recipients, and >100 recipients", () => {
    assert.throws(
      () => normalizeMailInput({ to: [], subject: "Hi", text: "Body" }),
      /At least one valid 'to' email address is required/
    );

    assert.throws(
      () => normalizeMailInput({ to: "not-an-email", subject: "Hi", text: "Body" }),
      /Invalid email address/
    );

    const tooMany = Array.from({ length: 101 }, (_, i) => `user${i}@example.com`);
    assert.throws(
      () => normalizeMailInput({ to: tooMany, subject: "Hi", text: "Body" }),
      /Total recipients cannot exceed 100/
    );
  });

  await t.test("renderMailTemplate escapes XSS and blocks javascript: URLs", () => {
    const rendered = renderMailTemplate({
      name: "WORKSPACE_INVITATION",
      data: {
        inviterName: '<script>alert(1)</script>',
        workspaceName: 'Acme & "Co"',
        role: "ADMIN",
        inviteUrl: "javascript:alert(1)",
        expiresInDays: 3,
      },
    });

    assert.ok(rendered.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
    assert.ok(rendered.html.includes("Acme &amp; &quot;Co&quot;"));
    assert.equal(rendered.html.includes("javascript:alert(1)"), false);
    assert.equal(sanitizeEmailUrl("https://app.tasknova.com/join"), "https://app.tasknova.com/join");
    assert.equal(escapeHtml("<b>x</b>"), "&lt;b&gt;x&lt;/b&gt;");
  });

  await t.test("isPermanentMailError distinguishes 5xx/auth errors from transient network/4xx errors", () => {
    assert.equal(isPermanentMailError({ responseCode: 550, message: "User unknown" }), true);
    assert.equal(isPermanentMailError({ code: "EAUTH", message: "Invalid login" }), true);
    assert.equal(isPermanentMailError({ code: "EENVELOPE", message: "Bad recipient" }), true);

    assert.equal(isPermanentMailError({ responseCode: 421, message: "Try again later" }), false);
    assert.equal(isPermanentMailError({ code: "ETIMEDOUT", message: "Timed out" }), false);
    assert.equal(isPermanentMailError({ code: "ECONNRESET", message: "Reset" }), false);
  });

  await t.test("computeNextMailRetryAt schedules progressive backoff across recovery attempts", () => {
    const before = Date.now();
    const r1 = computeNextMailRetryAt(1).getTime() - before;
    const r2 = computeNextMailRetryAt(2).getTime() - before;
    const r5 = computeNextMailRetryAt(5).getTime() - before;

    assert.ok(r1 >= 55_000 && r1 <= 65_000);
    assert.ok(r2 >= 295_000 && r2 <= 305_000);
    assert.ok(r5 >= 3_595_000 && r5 <= 3_605_000);
    assert.equal(MailOutboxStatus.DEAD_LETTER, "DEAD_LETTER");
  });
});
