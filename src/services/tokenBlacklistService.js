"use strict";

const crypto = require("crypto");
const redisService = require("./redisService");

const memoryBlacklist = new Map();

function tokenHash(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

function memoryIsBlacklisted(hash) {
  const expiresAt = memoryBlacklist.get(hash);
  if (!expiresAt) return false;
  if (expiresAt < Date.now()) {
    memoryBlacklist.delete(hash);
    return false;
  }
  return true;
}

async function blacklistToken(token, ttlSeconds = 86400) {
  const hash = tokenHash(token);
  const ttl = Math.max(1, Number(ttlSeconds) || 86400);

  if (redisService.isAvailable()) {
    try {
      await redisService.set(`jwt:blacklist:${hash}`, "1", ttl);
      return true;
    } catch (_) {
      /* fallback */
    }
  }
  memoryBlacklist.set(hash, Date.now() + ttl * 1000);
  return true;
}

async function isTokenBlacklisted(token) {
  const hash = tokenHash(token);

  if (redisService.isAvailable()) {
    try {
      const val = await redisService.get(`jwt:blacklist:${hash}`);
      if (val === "1") return true;
    } catch (_) {
      /* fallback */
    }
  }
  if (memoryIsBlacklisted(hash)) return true;
  return false;
}

async function blacklistTokenHash(hash, ttlSeconds = 86400) {
  const h = String(hash || "").trim();
  if (!h) return false;
  const ttl = Math.max(1, Number(ttlSeconds) || 86400);
  if (redisService.isAvailable()) {
    try {
      await redisService.set(`jwt:blacklist:${h}`, "1", ttl);
      return true;
    } catch (_) {
      /* fallback */
    }
  }
  memoryBlacklist.set(h, Date.now() + ttl * 1000);
  return true;
}

module.exports = {
  blacklistToken,
  blacklistTokenHash,
  isTokenBlacklisted,
  tokenHash
};
