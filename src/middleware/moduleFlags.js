"use strict";

const { ROLES } = require("../config/constants");
const systemConfigService = require("../services/systemConfigService");

const CACHE_TTL_MS = 60_000;
const flagCache = new Map();

function parseModuleFlag(value) {
  if (value === null || value === undefined || String(value).trim() === "") return true;
  const normalized = String(value).trim().toLowerCase();
  return !["0", "false", "off", "no", "disabled"].includes(normalized);
}

function isSuperSystemDeveloper(user) {
  return String(user?.role || "").toUpperCase() === ROLES.SUPER_SYSTEM_DEVELOPER;
}

function invalidateModuleFlagCache() {
  flagCache.clear();
}

async function checkModuleEnabled(moduleKey) {
  const key = String(moduleKey || "").trim();
  if (!key) {
    return { enabled: true, moduleKey: key };
  }

  const now = Date.now();
  const cached = flagCache.get(key);
  if (cached && now - cached.loadedAt < CACHE_TTL_MS) {
    return { enabled: cached.enabled, moduleKey: key };
  }

  const flag = await systemConfigService.get(`feature.module.${key}`);
  const enabled = parseModuleFlag(flag);
  flagCache.set(key, { enabled, loadedAt: now });
  return { enabled, moduleKey: key };
}

async function checkAnyModuleEnabled(moduleKeys = []) {
  const keys = Array.isArray(moduleKeys) ? moduleKeys.filter(Boolean) : [];
  if (!keys.length) {
    return { enabled: true, moduleKey: "" };
  }
  for (const key of keys) {
    // eslint-disable-next-line no-await-in-loop
    const result = await checkModuleEnabled(key);
    if (result.enabled) {
      return { enabled: true, moduleKey: key };
    }
  }
  return { enabled: false, moduleKey: keys[0] };
}

function buildDisabledResponse(moduleKey) {
  return {
    error: `The "${moduleKey}" module is disabled at runtime. Contact your System Developer to re-enable feature.module.${moduleKey} in Live Configuration.`,
    module_key: moduleKey,
    module_disabled: true
  };
}

function requireModuleEnabled(moduleKey) {
  return async (req, res, next) => {
    try {
      if (isSuperSystemDeveloper(req.user)) {
        return next();
      }
      const { enabled, moduleKey: key } = await checkModuleEnabled(moduleKey);
      if (!enabled) {
        return res.status(503).json(buildDisabledResponse(key));
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

function requireAnyModuleEnabled(moduleKeys = []) {
  const keys = Array.isArray(moduleKeys) ? moduleKeys.filter(Boolean) : [];
  return async (req, res, next) => {
    try {
      if (isSuperSystemDeveloper(req.user)) {
        return next();
      }
      const { enabled, moduleKey: key } = await checkAnyModuleEnabled(keys);
      if (!enabled) {
        return res.status(503).json(buildDisabledResponse(key));
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  parseModuleFlag,
  checkModuleEnabled,
  checkAnyModuleEnabled,
  requireModuleEnabled,
  requireAnyModuleEnabled,
  invalidateModuleFlagCache,
  isSuperSystemDeveloper
};
