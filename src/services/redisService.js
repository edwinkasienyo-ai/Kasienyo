"use strict";

/**
 * Shared Redis client with graceful in-memory fallback when REDIS_URL is unset
 * or Redis is unreachable (local dev continues without Redis).
 */

const Redis = require("ioredis");

let client = null;
let blockingClient = null;
let available = false;
let initAttempted = false;
let initPromise = null;
let redisErrorMuted = false;

const memoryStore = new Map();
const MEMORY_STORE_MAX_KEYS = Math.max(100, Number(process.env.REDIS_MEMORY_MAX_KEYS || 2000));
const REDIS_OP_TIMEOUT_MS = Number(process.env.REDIS_OP_TIMEOUT_MS || 2000);
const REDIS_CONNECT_TIMEOUT_MS = Number(process.env.REDIS_CONNECT_TIMEOUT_MS || 5000);
const BRPOP_TIMEOUT_BUFFER_MS = 200;

function effectiveBrpopTimeoutSeconds(requestedSeconds) {
  const maxWaitMs = Math.max(0, REDIS_OP_TIMEOUT_MS - BRPOP_TIMEOUT_BUFFER_MS);
  if (maxWaitMs < 500) return 0;
  const maxSec = Math.floor(maxWaitMs / 1000);
  return Math.min(requestedSeconds, Math.max(1, maxSec));
}

function isBrpopIdleTimeout(err) {
  const msg = String(err?.message || err).toLowerCase();
  return msg.includes("command timed out") || msg.includes("redis brpop timeout");
}

function markRedisDegraded(reason) {
  if (!available) return;
  available = false;
  // eslint-disable-next-line no-console
  console.warn("[redis] degraded to in-memory fallback:", reason || "operation timeout");
}

function withRedisTimeout(promise, label = "operation") {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`redis ${label} timeout`)), REDIS_OP_TIMEOUT_MS);
    })
  ]);
}

async function runRedisOp(label, fn, memoryFallback) {
  if (!isAvailable()) {
    return memoryFallback();
  }
  try {
    return await withRedisTimeout(fn(), label);
  } catch (err) {
    markRedisDegraded(err?.message || err);
    return memoryFallback();
  }
}

function getRedisUrl() {
  return String(process.env.REDIS_URL || "").trim();
}

/** Docker Compose hostname — invalid on PM2/native VPS (causes EAI_AGAIN redis spam). */
function isDockerOnlyRedisUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "redis" || host.endsWith(".redis");
  } catch (_) {
    return false;
  }
}

function isRedisConfigured() {
  const url = getRedisUrl();
  return Boolean(url) && !isDockerOnlyRedisUrl(url);
}

function isRedisExplicitlyDisabled() {
  const flag = String(process.env.IIMS_REDIS_ENABLED || "").trim().toLowerCase();
  return flag === "0" || flag === "false" || flag === "no" || flag === "off";
}

async function teardownRedisInstances(instances = []) {
  for (const inst of instances) {
    if (!inst) continue;
    try {
      inst.removeAllListeners();
      if (typeof inst.disconnect === "function") {
        inst.disconnect(false);
      } else if (typeof inst.quit === "function") {
        await inst.quit();
      }
    } catch (_) {
      /* ignore */
    }
  }
}

function logRedisOnce(message, err) {
  if (redisErrorMuted) return;
  redisErrorMuted = true;
  const detail = err?.message || err || "";
  // eslint-disable-next-line no-console
  console.warn(detail ? `${message}: ${detail}` : message);
}

async function initRedis() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    if (initAttempted) return { available, client };
    initAttempted = true;

    if (isRedisExplicitlyDisabled()) {
      // eslint-disable-next-line no-console
      console.log("[redis] disabled (IIMS_REDIS_ENABLED=0) — using in-memory fallback.");
      return { available: false, client: null };
    }

    const url = getRedisUrl();
    if (!url || isDockerOnlyRedisUrl(url)) {
      // eslint-disable-next-line no-console
      console.log(
        url && isDockerOnlyRedisUrl(url)
          ? "[redis] REDIS_URL uses Docker hostname — ignored on native VPS; in-memory fallback."
          : "[redis] REDIS_URL not set — using in-memory fallback."
      );
      return { available: false, client: null };
    }

    let instance = null;
    let blocking = null;
    try {
      const redisOptions = {
        maxRetriesPerRequest: 3,
        lazyConnect: true,
        enableOfflineQueue: false,
        enableReadyCheck: true,
        connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
        commandTimeout: REDIS_OP_TIMEOUT_MS,
        keepAlive: 30000,
        retryStrategy(times) {
          if (times > 2) return null;
          return Math.min(times * 200, 800);
        }
      };
      instance = new Redis(url, redisOptions);
      await instance.connect();
      await instance.ping();
      blocking = new Redis(url, {
        ...redisOptions,
        commandTimeout: undefined
      });
      await blocking.connect();
      instance.on("error", (err) => {
        logRedisOnce("[redis] error", err);
        markRedisDegraded(err?.message || err);
        teardownRedisInstances([instance, blocking]).finally(() => {
          client = null;
          blockingClient = null;
        });
      });
      blocking.on("error", (err) => {
        logRedisOnce("[redis] blocking client error", err);
        markRedisDegraded(err?.message || err);
        teardownRedisInstances([instance, blocking]).finally(() => {
          client = null;
          blockingClient = null;
        });
      });
      client = instance;
      blockingClient = blocking;
      available = true;
      redisErrorMuted = false;
      // eslint-disable-next-line no-console
      console.log("[redis] connected");
    } catch (err) {
      await teardownRedisInstances([instance, blocking]);
      available = false;
      client = null;
      blockingClient = null;
      logRedisOnce("[redis] unavailable — in-memory fallback", err);
    }
    return { available, client };
  })();
  return initPromise;
}

function getClient() {
  return available && client ? client : null;
}

function isAvailable() {
  return available && Boolean(client);
}

function memoryGet(key) {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt && entry.expiresAt < Date.now()) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
}

function memorySet(key, value, ttlSeconds = 0) {
  if (memoryStore.size >= MEMORY_STORE_MAX_KEYS && !memoryStore.has(key)) {
    const firstKey = memoryStore.keys().next().value;
    if (firstKey !== undefined) memoryStore.delete(firstKey);
  }
  const expiresAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0;
  memoryStore.set(key, { value, expiresAt });
}

function memoryDel(key) {
  memoryStore.delete(key);
}

function memoryIncr(key, ttlSeconds = 0) {
  const current = Number(memoryGet(key) || 0) + 1;
  memorySet(key, String(current), ttlSeconds);
  return current;
}

async function get(key) {
  return runRedisOp("get", () => client.get(key), () => memoryGet(key));
}

async function set(key, value, ttlSeconds = 0) {
  const wrote = await runRedisOp(
    "set",
    async () => {
      if (ttlSeconds > 0) {
        await client.set(key, value, "EX", ttlSeconds);
      } else {
        await client.set(key, value);
      }
      return true;
    },
    () => {
      memorySet(key, value, ttlSeconds);
      return true;
    }
  );
  if (!isAvailable()) {
    memorySet(key, value, ttlSeconds);
  }
  return wrote;
}

async function del(key) {
  const removed = await runRedisOp(
    "del",
    () => client.del(key).then(() => true),
    () => {
      memoryDel(key);
      return true;
    }
  );
  if (!isAvailable()) {
    memoryDel(key);
  }
  return removed;
}

async function incr(key, ttlSeconds = 0) {
  const count = await runRedisOp(
    "incr",
    async () => {
      const next = await client.incr(key);
      if (next === 1 && ttlSeconds > 0) {
        await client.expire(key, ttlSeconds);
      }
      return next;
    },
    () => memoryIncr(key, ttlSeconds)
  );
  if (!isAvailable()) {
    return memoryIncr(key, ttlSeconds);
  }
  return count;
}

async function lpush(key, value) {
  if (isAvailable()) {
    try {
      return await client.lpush(key, value);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn("[redis] lpush failed:", err?.message);
    }
  }
  const list = JSON.parse(memoryGet(key) || "[]");
  list.unshift(value);
  memorySet(key, JSON.stringify(list));
  return list.length;
}

async function brpop(key, timeoutSeconds = 5) {
  if (isAvailable() && blockingClient) {
    const waitSec = effectiveBrpopTimeoutSeconds(timeoutSeconds);
    try {
      const result = await blockingClient.brpop(key, waitSec);
      return result ? result[1] : null;
    } catch (err) {
      if (isBrpopIdleTimeout(err)) {
        return null;
      }
      // eslint-disable-next-line no-console
      console.warn("[redis] brpop failed:", err?.message);
      return null;
    }
  }
  const list = JSON.parse(memoryGet(key) || "[]");
  if (!list.length) return null;
  const item = list.pop();
  memorySet(key, JSON.stringify(list));
  return item;
}

async function llen(key) {
  if (isAvailable()) {
    try {
      return await client.llen(key);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn("[redis] llen failed:", err?.message);
    }
  }
  const list = JSON.parse(memoryGet(key) || "[]");
  return list.length;
}

async function ping() {
  if (!isAvailable()) return { ok: false, backend: "memory" };
  try {
    const pong = await client.ping();
    return { ok: pong === "PONG", backend: "redis" };
  } catch (err) {
    return { ok: false, backend: "redis", error: err?.message };
  }
}

async function getHealth() {
  const configured = isRedisConfigured();
  const pingResult = await ping();
  return {
    configured,
    available: isAvailable(),
    backend: pingResult.backend,
    ok: !configured || pingResult.ok
  };
}

async function close() {
  if (blockingClient) {
    try {
      await blockingClient.quit();
    } catch (_) {
      /* ignore */
    }
  }
  if (client) {
    try {
      await client.quit();
    } catch (_) {
      /* ignore */
    }
  }
  blockingClient = null;
  client = null;
  available = false;
}

async function scanDelPrefix(prefix) {
  if (!isAvailable() || !prefix) return 0;
  let cursor = "0";
  let deleted = 0;
  do {
    const reply = await withRedisTimeout(
      client.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 250),
      "scan"
    );
    cursor = String(reply?.[0] || "0");
    const keys = Array.isArray(reply?.[1]) ? reply[1] : [];
    if (keys.length) {
      await withRedisTimeout(client.del(...keys), "del");
      deleted += keys.length;
    }
  } while (cursor !== "0");
  return deleted;
}

module.exports = {
  initRedis,
  getClient,
  isAvailable,
  isRedisConfigured,
  get,
  set,
  del,
  incr,
  lpush,
  brpop,
  llen,
  ping,
  getHealth,
  close,
  scanDelPrefix
};
