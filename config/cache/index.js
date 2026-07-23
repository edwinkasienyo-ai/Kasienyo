"use strict";

module.exports = {
  redisUrl: process.env.REDIS_URL || "redis://127.0.0.1:6379",
  redisPrefix: process.env.REDIS_PREFIX || "imis:",
  defaultTtlSec: Number(process.env.CACHE_DEFAULT_TTL_SEC || 300)
};
