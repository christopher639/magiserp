import test from "node:test";
import assert from "node:assert/strict";
import { normalizeApiError } from "./errors.mjs";

test("maps PostgreSQL unique violations to a user-friendly conflict", () => {
  assert.deepEqual(
    normalizeApiError({ code: "23505", detail: "private database detail" }),
    {
      statusCode: 409,
      message: "The account could not be saved because a conflicting record already exists. Check the details or contact the school administrator.",
    },
  );
});

test("preserves explicit duplicate-email guidance", () => {
  const error = Object.assign(
    new Error("An account with this email already exists. Sign in or reset your password."),
    { statusCode: 409 },
  );

  assert.deepEqual(normalizeApiError(error), {
    statusCode: 409,
    message: "An account with this email already exists. Sign in or reset your password.",
  });
});
