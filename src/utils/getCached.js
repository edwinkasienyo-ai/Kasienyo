"use strict";

const redisService = require("../services/redisService");

/**
 * Redis cache with DB/compute fallback — app keeps working when Redis is down.
 * @param {string} key
 * @param {() => Promise<any>} fallbackFn
 * @param {number} ttlSec
 */
async function getCached(key, fallbackFn, ttlSec = 300) {
  try {
    if (redisService.isAvailable()) {
      const cached = await redisService.get(key);
      if (cached != null && cached !== "") {
        try {
          return JSON.parse(cached);
        } catch (_) {
          return cached;
        }
      }
    }
  } catch (redisErr) {
    // eslint-disable-next-line no-console
    console.warn("[getCached] Redis unavailable, falling back:", redisErr.message || redisErr);
  }

  const fresh = await fallbackFn();
  try {
    if (redisService.isAvailable()) {
      await redisService.set(key, JSON.stringify(fresh), ttlSec);
    }
  } catch (_) {
    /* ignore cache write failures */
  }
  return fresh;
}

module.exports = { getCached };
