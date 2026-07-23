"use strict";

const redisService = require("../services/redisService");

const MEMORY_TRACKERS = new Map();

function getClientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.ip || req.connection?.remoteAddress || "unknown";
}

function pruneMemoryTracker(tracker, windowStart) {
  for (const [storedKey, stamps] of tracker.entries()) {
    const kept = stamps.filter((stamp) => stamp > windowStart);
    if (!kept.length) tracker.delete(storedKey);
    else tracker.set(storedKey, kept);
  }
}

function enforceMemoryRateLimit({ key, maxRequests, windowMs, tracker }) {
  const now = Date.now();
  const windowStart = now - windowMs;
  const history = tracker.get(key) || [];
  const recent = history.filter((stamp) => stamp > windowStart);
  if (recent.length >= maxRequests) {
    const retryMs = Math.max(windowMs - (now - recent[0]), 1000);
    return {
      limited: true,
      retry_after_seconds: Math.ceil(retryMs / 1000)
    };
  }
  recent.push(now);
  tracker.set(key, recent);
  if (tracker.size > 5000) pruneMemoryTracker(tracker, windowStart);
  return { limited: false };
}

/**
 * Redis-backed sliding-window rate limiter with in-memory fallback.
 * @param {{ bucket: string, maxRequests: number, windowMs: number, skip?: (req) => boolean }} opts
 */
function createRateLimiter({ bucket, maxRequests, windowMs, skip }) {
  const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
  const tracker = MEMORY_TRACKERS.get(bucket) || new Map();
  MEMORY_TRACKERS.set(bucket, tracker);

  return async function rateLimitMiddleware(req, res, next) {
    if (typeof skip === "function" && skip(req)) {
      return next();
    }

    const ip = getClientIp(req);
    const key = `ratelimit:${bucket}:${ip}`;

    if (redisService.isAvailable()) {
      try {
        const count = await redisService.incr(key, windowSec);
        if (count > maxRequests) {
          const ttl = windowSec;
          return res.status(429).json({
            error: "Too many requests. Please wait and try again.",
            retry_after_seconds: ttl,
            bucket
          });
        }
        return next();
      } catch (_) {
        /* fall through to memory */
      }
    }

    const memoryKey = `${bucket}:${ip}`;
    const result = enforceMemoryRateLimit({
      key: memoryKey,
      maxRequests,
      windowMs,
      tracker
    });
    if (result.limited) {
      return res.status(429).json({
        error: "Too many requests. Please wait and try again.",
        retry_after_seconds: result.retry_after_seconds,
        bucket
      });
    }
    return next();
  };
}

function skipHealthEndpoints(req) {
  const path = String(req.path || "");
  return path.startsWith("/api/health");
}

module.exports = {
  createRateLimiter,
  getClientIp,
  skipHealthEndpoints
};
