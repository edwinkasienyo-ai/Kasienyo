"use strict";

const db = require("../config/db");
const { query } = db;

const CACHE_TTL_MS = Math.max(5000, Number(process.env.SYSTEM_CONFIG_CACHE_TTL_MS || 30000));
let cacheLoadedAt = 0;
let cachedMap = new Map();

/** Maps DB config keys to process.env fallbacks. DB values take precedence at runtime. */
const ENV_FALLBACKS = {
  "email.smtp_host": "SMTP_HOST",
  "email.smtp_port": "SMTP_PORT",
  "email.smtp_secure": "SMTP_SECURE",
  "email.smtp_user": "SMTP_USER",
  "email.smtp_pass": "SMTP_PASS",
  "email.smtp_from": "SMTP_FROM",
  "email.smtp_from_name": "SMTP_FROM_NAME",
  "email.sendgrid_api_key": "SENDGRID_API_KEY",
  "email.sendgrid_from": "SENDGRID_FROM",
  "email.sendgrid_from_name": "SENDGRID_FROM_NAME",
  "sms.at_api_key": "AT_API_KEY",
  "sms.at_username": "AT_USERNAME",
  "sms.at_from": "AT_FROM",
  "sms.at_sender_id": "AT_SENDER_ID",
  "sms.default_sender": "SMS_DEFAULT_SENDER",
  "sms.provider": "SMS_PROVIDER",
  "sms.twilio_account_sid": "TWILIO_ACCOUNT_SID",
  "sms.twilio_auth_token": "TWILIO_AUTH_TOKEN",
  "sms.twilio_from": "TWILIO_FROM",
  "sms.twilio_verify_service_sid": "TWILIO_VERIFY_SERVICE_SID",
  "branding.site_name": "SMTP_FROM_NAME",
  "branding.support_email": "SECURITY_ALERT_EMAIL",
  "urls.site_url": "FRONTEND_ORIGIN",
  "urls.admission_portal_url": "ADMISSION_PUBLIC_BASE_URL",
  "feature.otp_required": "IMIS_LOGIN_REQUIRE_OTP",
  "feature.csrf_enabled": "IIMS_CSRF_ENABLED",
  "feature.backup_enabled": "BACKUP_ENABLED"
};

const DEFAULTS = {
  "urls.site_url": "https://www.theimis.com",
  "branding.site_name": "IMIS Basic Education",
  "branding.support_email": "developer@theimis.com"
};

const CONFIG_CATALOG = [
  { key: "email.smtp_host", category: "email", label: "SMTP Host", secret: false },
  { key: "email.smtp_port", category: "email", label: "SMTP Port", secret: false },
  { key: "email.smtp_secure", category: "email", label: "SMTP Secure (true/false)", secret: false },
  { key: "email.smtp_user", category: "email", label: "SMTP User", secret: false },
  { key: "email.smtp_pass", category: "email", label: "SMTP Password", secret: true },
  { key: "email.smtp_from", category: "email", label: "SMTP From Address", secret: false },
  { key: "email.smtp_from_name", category: "email", label: "Email From Name", secret: false },
  { key: "email.sendgrid_api_key", category: "email", label: "SendGrid API Key", secret: true },
  { key: "email.sendgrid_from", category: "email", label: "SendGrid From", secret: false },
  { key: "email.sendgrid_from_name", category: "email", label: "SendGrid From Name", secret: false },
  { key: "sms.at_api_key", category: "sms", label: "Africa's Talking API Key", secret: true },
  { key: "sms.at_username", category: "sms", label: "Africa's Talking Username", secret: false },
  { key: "sms.at_from", category: "sms", label: "Africa's Talking Sender ID", secret: false },
  { key: "sms.twilio_account_sid", category: "sms", label: "Twilio Account SID", secret: false },
  { key: "sms.twilio_auth_token", category: "sms", label: "Twilio Auth Token", secret: true },
  { key: "sms.twilio_from", category: "sms", label: "Twilio From Number", secret: false },
  { key: "branding.site_name", category: "branding", label: "Site / Product Name", secret: false },
  { key: "branding.support_email", category: "branding", label: "Support Email", secret: false },
  { key: "urls.site_url", category: "urls", label: "Public Site URL", secret: false },
  { key: "urls.admission_portal_url", category: "urls", label: "Admission Portal Base URL", secret: false },
  { key: "feature.otp_required", category: "feature_flags", label: "Require OTP at Login", secret: false },
  { key: "feature.csrf_enabled", category: "feature_flags", label: "CSRF Protection Enabled", secret: false },
  { key: "feature.backup_enabled", category: "feature_flags", label: "Automated Backups Enabled", secret: false }
];

function invalidateCache() {
  cacheLoadedAt = 0;
  cachedMap = new Map();
}

async function loadCache(force = false) {
  const now = Date.now();
  if (!force && cacheLoadedAt && now - cacheLoadedAt < CACHE_TTL_MS) {
    return cachedMap;
  }
  const rows = await query(
    `SELECT config_key, config_value, category, updated_at, updated_by
     FROM system_config
     ORDER BY config_key ASC`
  ).catch(() => []);
  const next = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    next.set(String(row.config_key), {
      value: row.config_value,
      category: row.category,
      updated_at: row.updated_at,
      updated_by: row.updated_by
    });
  }
  cachedMap = next;
  cacheLoadedAt = now;
  return cachedMap;
}

function resolveFallback(key) {
  const envName = ENV_FALLBACKS[key];
  if (envName && process.env[envName] !== undefined && String(process.env[envName]).trim() !== "") {
    return String(process.env[envName]).trim();
  }
  if (DEFAULTS[key] !== undefined) return DEFAULTS[key];
  return "";
}

async function get(key) {
  const map = await loadCache();
  const row = map.get(String(key));
  if (row && row.value !== null && String(row.value).trim() !== "") {
    return String(row.value).trim();
  }
  return resolveFallback(key);
}

async function getEffectiveEnv() {
  const map = await loadCache();
  const out = { ...process.env };
  for (const [key, envName] of Object.entries(ENV_FALLBACKS)) {
    const row = map.get(key);
    if (row && row.value !== null && String(row.value).trim() !== "") {
      out[envName] = String(row.value).trim();
    }
  }
  return out;
}

async function getAllForApi({ includeSecrets = false } = {}) {
  const map = await loadCache(true);
  return CONFIG_CATALOG.map((item) => {
    const row = map.get(item.key);
    const dbValue = row?.value !== null && row?.value !== undefined ? String(row.value) : "";
    const effective = dbValue.trim() || resolveFallback(item.key);
    let displayValue = effective;
    if (item.secret && effective && !includeSecrets) {
      displayValue = effective.length <= 4 ? "****" : `${effective.slice(0, 2)}${"*".repeat(Math.min(8, effective.length - 4))}${effective.slice(-2)}`;
    }
    return {
      key: item.key,
      category: item.category,
      label: item.label,
      secret: item.secret,
      value: includeSecrets ? effective : displayValue,
      raw_value: includeSecrets ? effective : dbValue || "",
      source: dbValue.trim() ? "database" : resolveFallback(item.key) ? "env" : "default",
      updated_at: row?.updated_at || null,
      updated_by: row?.updated_by || null
    };
  });
}

async function patchDynamicConfig(updates = [], userId = null, category = "feature_flags") {
  const applied = [];
  for (const entry of Array.isArray(updates) ? updates : []) {
    const key = String(entry?.key || "").trim();
    if (!key) continue;
    const value = entry?.value === null || entry?.value === undefined ? "" : String(entry.value);
    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT INTO system_config (config_key, config_value, category, updated_by)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE config_value = VALUES(config_value), category = VALUES(category),
         updated_by = VALUES(updated_by), updated_at = CURRENT_TIMESTAMP`,
      [key, value, category, userId]
    );
    applied.push({ key, value: key.includes("pass") || key.includes("token") || key.includes("secret") ? "[redacted]" : value });
  }
  invalidateCache();
  return applied;
}

async function patchConfig(updates = [], userId = null) {
  const allowedKeys = new Set(CONFIG_CATALOG.map((item) => item.key));
  const dynamicKeys = updates.filter((entry) => {
    const key = String(entry?.key || "").trim();
    return key.startsWith("feature.module.");
  });
  const catalogUpdates = updates.filter((entry) => {
    const key = String(entry?.key || "").trim();
    return allowedKeys.has(key);
  });
  const applied = [];
  if (dynamicKeys.length) {
    applied.push(...(await patchDynamicConfig(dynamicKeys, userId, "feature_flags")));
  }
  for (const entry of catalogUpdates) {
    const key = String(entry?.key || "").trim();
    if (!allowedKeys.has(key)) continue;
    const value = entry?.value === null || entry?.value === undefined ? "" : String(entry.value);
    const meta = CONFIG_CATALOG.find((item) => item.key === key);
    await query(
      `INSERT INTO system_config (config_key, config_value, category, updated_by)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE config_value = VALUES(config_value), category = VALUES(category),
         updated_by = VALUES(updated_by), updated_at = CURRENT_TIMESTAMP`,
      [key, value, meta?.category || "general", userId]
    );
    applied.push({ key, value: meta?.secret ? "[redacted]" : value });
  }
  invalidateCache();
  return applied;
}

async function seedDefaultsIfEmpty() {
  const rows = await query(`SELECT COUNT(*) AS total FROM system_config`).catch(() => [{ total: 0 }]);
  if (Number(rows[0]?.total || 0) > 0) return { skipped: true };
  const seeds = [
    { key: "urls.site_url", value: "https://www.theimis.com" },
    { key: "branding.site_name", value: "IMIS Basic Education" },
    { key: "branding.support_email", value: "developer@theimis.com" }
  ];
  for (const seed of seeds) {
    const meta = CONFIG_CATALOG.find((item) => item.key === seed.key);
    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT IGNORE INTO system_config (config_key, config_value, category) VALUES (?, ?, ?)`,
      [seed.key, seed.value, meta?.category || "general"]
    );
  }
  invalidateCache();
  return { seeded: seeds.length };
}

module.exports = {
  CONFIG_CATALOG,
  invalidateCache,
  get,
  getEffectiveEnv,
  getAllForApi,
  patchConfig,
  patchDynamicConfig,
  seedDefaultsIfEmpty
};
