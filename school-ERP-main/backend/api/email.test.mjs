import test from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, sendResendEmail } from "./email.mjs";

test("requires server-side Resend configuration", async () => {
  await assert.rejects(
    sendResendEmail({ to: "person@example.com", subject: "Hello", html: "<p>Hi</p>" }, { apiKey: "", from: "" }),
    { statusCode: 503 },
  );
});

test("sends a validated email through Resend without exposing provider response details", async () => {
  let request;
  const result = await sendResendEmail(
    { to: "person@example.com", subject: "Hello", html: "<p>Hi</p>" },
    { apiKey: "test-key", from: "MAGIS <noreply@example.com>" },
    async (url, options) => {
      request = { url, options };
      return { ok: true, json: async () => ({ id: "email-id" }) };
    },
  );
  assert.equal(request.url, "https://api.resend.com/emails");
  assert.equal(request.options.headers.Authorization, "Bearer test-key");
  assert.equal(JSON.parse(request.options.body).from, "MAGIS <noreply@example.com>");
  assert.deepEqual(result, { id: "email-id" });
});

test("escapes untrusted email template values", () => {
  assert.equal(escapeHtml(`<script>alert("x")</script>`), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
});
