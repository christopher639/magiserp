import { isIP } from "node:net";

export class FixedWindowRateLimiter {
  constructor(maxEntries = 10_000) {
    this.maxEntries = maxEntries;
    this.buckets = new Map();
  }

  consume(key, limit, windowMs, now = Date.now()) {
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      this.buckets.set(key, bucket);
    }

    if (bucket.count >= limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      };
    }
    bucket.count += 1;
    this.prune(now);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  prune(now = Date.now()) {
    if (this.buckets.size <= this.maxEntries) return;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
      if (this.buckets.size <= this.maxEntries) break;
    }
  }
}

export function getClientAddress(request, trustForwarded = process.env.RENDER === "true") {
  const remoteAddress = request.socket?.remoteAddress || "unknown";
  if (!trustForwarded) return remoteAddress;

  const forwardedFor = request.headers?.["x-forwarded-for"];
  const candidate = typeof forwardedFor === "string" ? forwardedFor.split(",")[0].trim() : "";
  return isIP(candidate) ? candidate : remoteAddress;
}
