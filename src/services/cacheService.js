"use strict";

const crypto = require("crypto");
const redisService = require("./redisService");

const memoryCache = new Map();

function cacheKey(namespace, parts) {
  const h = crypto.createHash("sha256");
  h.update(String(namespace || "default"));
  h.update("|");
  h.update(JSON.stringify(parts || {}));
  return `cache:${namespace}:${h.digest("hex").slice(0, 32)}`;
}

function memoryGet(key) {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

function memorySet(key, value, ttlSeconds) {
  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000
  });
}

function pruneMemoryCache() {
  const now = Date.now();
  for (const [key, entry] of memoryCache.entries()) {
    if (entry.expiresAt < now) memoryCache.delete(key);
  }
}

async function get(namespace, parts) {
  const key = cacheKey(namespace, parts);
  if (redisService.isAvailable()) {
    try {
      const raw = await redisService.get(key);
      if (raw !== null && raw !== undefined) {
        return JSON.parse(raw);
      }
    } catch (_) {
      /* fallback */
    }
  }
  return memoryGet(key);
}

async function set(namespace, parts, value, ttlSeconds = 120) {
  const key = cacheKey(namespace, parts);
  const serialized = JSON.stringify(value);
  if (redisService.isAvailable()) {
    try {
      await redisService.set(key, serialized, ttlSeconds);
      return;
    } catch (_) {
      /* fallback */
    }
  }
  memorySet(key, value, ttlSeconds);
}

async function del(namespace, parts) {
  const key = cacheKey(namespace, parts);
  await redisService.del(key);
  memoryCache.delete(key);
}

async function delPrefix(namespace) {
  const prefix = `cache:${String(namespace || "default")}:`;
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) memoryCache.delete(key);
  }
  if (redisService.isAvailable() && typeof redisService.scanDelPrefix === "function") {
    try {
      await redisService.scanDelPrefix(prefix);
    } catch (_) {
      /* memory fallback already cleared */
    }
  }
}

async function getOrSet(namespace, parts, ttlSeconds, loader) {
  const cached = await get(namespace, parts);
  if (cached !== null && cached !== undefined) {
    return { value: cached, hit: true };
  }
  const value = await loader();
  if (value !== undefined) {
    await set(namespace, parts, value, ttlSeconds);
  }
  return { value, hit: false };
}

function stats() {
  pruneMemoryCache();
  return {
    memory_entries: memoryCache.size,
    redis_available: redisService.isAvailable()
  };
}

module.exports = {
  cacheKey,
  get,
  set,
  del,
  delPrefix,
  getOrSet,
  stats
};
