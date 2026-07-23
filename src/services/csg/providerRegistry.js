"use strict";

const { CentralSmsGatewayProvider } = require("./providers/centralSmsGatewayProvider");
const { AfricasTalkingProvider } = require("./providers/africasTalkingProvider");
const { TwilioProvider } = require("./providers/twilioProvider");
const { parseJson, relayConfigFromEnv } = require("./csgRepository");

const FACTORIES = {
  "imis-central-sms-gateway": (cfg) => new CentralSmsGatewayProvider({ relayConfig: cfg }),
  "africas-talking": (cfg) => new AfricasTalkingProvider(cfg),
  twilio: (cfg) => new TwilioProvider(cfg)
};

const instanceCache = new Map();

function isCsgEnabled() {
  return String(process.env.CSG_ENABLED || "1").trim() !== "0";
}

function buildInstance(providerKey, config = {}) {
  const factory = FACTORIES[providerKey];
  if (!factory) return null;
  return factory(config);
}

function getProviderInstance(providerKey, configOverride = null) {
  const cacheKey = `${providerKey}:${JSON.stringify(configOverride || {})}`;
  if (instanceCache.has(cacheKey)) return instanceCache.get(cacheKey);
  const cfg = configOverride || relayConfigFromEnv();
  const inst = buildInstance(providerKey, cfg);
  if (inst) instanceCache.set(cacheKey, inst);
  return inst;
}

async function loadProvidersFromDb(query) {
  try {
    const { listProviders } = require("./csgRepository");
    const rows = await listProviders(query);
    return (rows || []).map((row) => ({
      ...row,
      config: parseJson(row.config_json, {}),
      capabilities: parseJson(row.capabilities_json, {})
    }));
  } catch (_) {
    return [];
  }
}

async function resolveProviderChain(query, { messageType = "manual", institutionId = null } = {}) {
  const dbRows = await loadProvidersFromDb(query);
  let chain = dbRows.filter((r) => r.enabled);
  if (messageType === "otp") {
    chain = chain.sort((a, b) => Number(a.priority || 100) - Number(b.priority || 100));
  } else {
    chain = chain.sort((a, b) => Number(a.priority || 100) - Number(b.priority || 100));
  }
  if (institutionId) {
    chain = chain.filter((r) => {
      const scope = parseJson(r.institution_scope, null);
      return !scope || (Array.isArray(scope) && scope.includes(Number(institutionId)));
    });
  }
  return chain.map((row) => ({
    row,
    instance: getProviderInstance(row.provider_key, row.config)
  })).filter((x) => x.instance);
}

async function sendViaChain(chain, payload) {
  let lastError = null;
  for (const { row, instance } of chain) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const health = await instance.healthCheck();
      if (health && health.online === false && row.provider_type === "android_gateway") {
        lastError = new Error(`${row.provider_key} offline`);
        continue;
      }
      // eslint-disable-next-line no-await-in-loop
      const result = await instance.send(payload);
      if (result?.success) {
        return { ...result, providerKey: row.provider_key };
      }
      lastError = new Error(result?.error || "Send failed");
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error("No SMS provider available.");
}

function clearProviderCache() {
  instanceCache.clear();
}

module.exports = {
  isCsgEnabled,
  getProviderInstance,
  loadProvidersFromDb,
  resolveProviderChain,
  sendViaChain,
  clearProviderCache,
  FACTORIES
};
