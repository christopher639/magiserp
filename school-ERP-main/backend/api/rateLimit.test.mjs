import test from "node:test";
import assert from "node:assert/strict";
import { FixedWindowRateLimiter, getClientAddress } from "./rateLimit.mjs";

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

test("uses the forwarded client address only when the proxy is trusted", () => {
  const request = {
    socket: { remoteAddress: "10.0.0.2" },
    headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" },
  };

  assert.equal(getClientAddress(request, false), "10.0.0.2");
  assert.equal(getClientAddress(request, true), "203.0.113.5");
});

test("ignores invalid forwarded addresses and falls back to the socket address", () => {
  const request = {
    socket: { remoteAddress: "10.0.0.2" },
    headers: { "x-forwarded-for": "not-an-ip, 10.0.0.1" },
  };

  assert.equal(getClientAddress(request, true), "10.0.0.2");
});
