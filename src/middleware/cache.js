"use strict";

const redisService = require("../services/redisService");

const REDIS_PREFIX = "imis:mw:";

function createCacheStore(stdTTL = 900, checkperiod = 60) {
  const entries = new Map();
  let hits = 0;
  let misses = 0;

  const sweep = () => {
    const now = Date.now();
    for (const [key, entry] of entries) {
      if (entry.expiresAt && entry.expiresAt <= now) entries.delete(key);
    }
  };

  const timer = setInterval(sweep, Math.max(15000, checkperiod * 1000));
  if (typeof timer.unref === "function") timer.unref();

  return {
    async get(key) {
      if (redisService.isAvailable()) {
        try {
          const raw = await redisService.get(`${REDIS_PREFIX}${key}`);
          if (raw !== null && raw !== undefined) {
            hits += 1;
            return JSON.parse(raw);
          }
        } catch (_) {
          /* memory fallback */
        }
      }
      const entry = entries.get(key);
      if (!entry) {
        misses += 1;
        return undefined;
      }
      if (entry.expiresAt && entry.expiresAt <= Date.now()) {
        entries.delete(key);
        misses += 1;
        return undefined;
      }
      hits += 1;
      return entry.value;
    },
    async set(key, value, ttl = stdTTL) {
      if (value === undefined) return false;
      entries.set(key, { value, expiresAt: Date.now() + Math.max(1, ttl) * 1000 });
      if (redisService.isAvailable()) {
        try {
          await redisService.set(`${REDIS_PREFIX}${key}`, JSON.stringify(value), ttl);
        } catch (_) {
          /* memory copy already set */
        }
      }
      return true;
    },
    async del(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const key of list) {
        entries.delete(key);
        if (redisService.isAvailable()) {
          await redisService.del(`${REDIS_PREFIX}${key}`).catch(() => {});
        }
      }
    },
    keys() {
      sweep();
      return [...entries.keys()];
    },
    getStats() {
      return { hits, misses, keys: entries.size, redis: redisService.isAvailable() };
    }
  };
}

const CACHE = {
  static: createCacheStore(1800, 300),
  dashboard: createCacheStore(120, 30),
  permissions: createCacheStore(900, 60),
  exam: createCacheStore(60, 15)
};

const KEYS = {
  institutionProfile: (id) => `inst:${id}:profile`,
  institutionSettings: (id) => `inst:${id}:settings`,
  academicYear: (id) => `inst:${id}:academic_year`,
  currentTerm: (id) => `inst:${id}:current_term`,
  learningAreas: (id) => `inst:${id}:learning_areas`,
  cbcCurriculum: () => "cbc:curriculum",
  userPermissions: (userId, instId) => `perm:${userId}:${instId}`,
  userProfile: (userId) => `user:${userId}:profile`,
  dashboardStats: (id) => `inst:${id}:dash_stats`,
  examStatus: (id, batchId) => `inst:${id}:exam:${batchId}:status`,
  attendanceSummary: (id, date) => `inst:${id}:att:${date}`,
  feeSummary: (id, termId) => `inst:${id}:fee:${termId}`,
  timetable: (staffId, day) => `tt:${staffId}:${day}`,
  streams: (id) => `inst:${id}:streams`,
  grades: (id) => `inst:${id}:grades`
};

async function getOrSet(cacheInstance, key, fetchFn, ttl) {
  const cached = await cacheInstance.get(key);
  if (cached !== undefined) return cached;
  const fresh = await fetchFn();
  if (fresh !== null && fresh !== undefined) await cacheInstance.set(key, fresh, ttl);
  return fresh;
}

async function invalidateInstitution(institutionId) {
  const prefix = `inst:${institutionId}:`;
  for (const cache of Object.values(CACHE)) {
    const keys = cache.keys().filter((key) => key.startsWith(prefix));
    if (keys.length) await cache.del(keys);
  }
  if (redisService.isAvailable()) {
    await redisService.scanDelPrefix(`${REDIS_PREFIX}inst:${institutionId}:`).catch(() => {});
  }
}

async function invalidateUser(userId) {
  const permKeys = CACHE.permissions.keys().filter((key) => key.startsWith(`perm:${userId}:`));
  if (permKeys.length) await CACHE.permissions.del(permKeys);
  await CACHE.static.del(KEYS.userProfile(userId));
  if (redisService.isAvailable()) {
    await redisService.scanDelPrefix(`${REDIS_PREFIX}perm:${userId}:`).catch(() => {});
    await redisService.del(`${REDIS_PREFIX}${KEYS.userProfile(userId)}`).catch(() => {});
  }
}

function cacheMiddleware(req, res, next) {
  req.cache = CACHE;
  req.cacheKeys = KEYS;
  req.getOrSet = getOrSet;
  req.invalidateInstitution = invalidateInstitution;
  req.invalidateUser = invalidateUser;
  next();
}

function getCacheStats() {
  return {
    static: { keys: CACHE.static.keys().length, ...CACHE.static.getStats() },
    dashboard: { keys: CACHE.dashboard.keys().length, ...CACHE.dashboard.getStats() },
    permissions: { keys: CACHE.permissions.keys().length, ...CACHE.permissions.getStats() },
    exam: { keys: CACHE.exam.keys().length, ...CACHE.exam.getStats() },
    redis_available: redisService.isAvailable()
  };
}

module.exports = {
  CACHE,
  KEYS,
  getOrSet,
  invalidateInstitution,
  invalidateUser,
  cacheMiddleware,
  getCacheStats
};
