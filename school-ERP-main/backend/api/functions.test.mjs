import test from "node:test";
import assert from "node:assert/strict";
import { executeFunction, functionPolicy } from "./functions.mjs";

test("public email function verifies the submitted contact record", async () => {
  let emailSent = false;
  const pool = {
    query: async () => ({ rows: [] }),
  };
  await assert.rejects(
    executeFunction("send-contact-confirmation", {
      name: "Visitor",
      email: "visitor@example.com",
      message: "Hello",
    }, {
      pool,
      sendEmail: async () => { emailSent = true; },
    }),
    { statusCode: 403 },
  );
  assert.equal(emailSent, false);
});

test("application confirmation uses verified database details", async () => {
  let message;
  const pool = {
    query: async () => ({
      rows: [{
        application_number: "APP-1",
        parent_first_name: "Parent",
        first_name: "<Child>",
        last_name: "Learner",
        applying_for_grade_name: "Grade 1",
      }],
    }),
  };
  const result = await executeFunction("send-application-confirmation", {
    parentEmail: "parent@example.com",
    applicationNumber: "APP-1",
    childName: "Forged name",
  }, {
    pool,
    sendEmail: async (email) => { message = email; },
  });
  assert.equal(result.success, true);
  assert.equal(message.to, "parent@example.com");
  assert.match(message.html, /&lt;Child&gt;/);
  assert.doesNotMatch(message.html, /Forged name/);
});

test("unsupported services fail explicitly and are protected by role policy", async () => {
  assert.equal(functionPolicy("send-otp-sms").access, "public");
  assert.deepEqual(functionPolicy("send-report-card-email").roles, ["admin", "developer", "finance"]);
  await assert.rejects(executeFunction("send-otp-sms", {}), { statusCode: 501 });
  await assert.rejects(executeFunction("unregistered-function", {}), { statusCode: 404 });
});
