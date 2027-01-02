import test from "node:test";
import assert from "node:assert/strict";
import { FixedWindowRateLimiter } from "./rateLimit.mjs";

test("enforces and expires a fixed request window", () => {
  const limiter = new FixedWindowRateLimiter();
  assert.equal(limiter.consume("ip:signin", 2, 1000, 100).allowed, true);
  assert.equal(limiter.consume("ip:signin", 2, 1000, 200).allowed, true);
  assert.deepEqual(limiter.consume("ip:signin", 2, 1000, 300), {
    allowed: false,
    retryAfterSeconds: 1,
  });
  assert.equal(limiter.consume("ip:signin", 2, 1000, 1100).allowed, true);
});
