"use strict";

const { query } = require("../config/db");

const MFA_REQUIRED_ROLES = new Set(
  String(
    process.env.MFA_REQUIRED_ROLES ||
      "SUPER_SYSTEM_DEVELOPER,SYSTEM_DEVELOPER,SYSTEM_ADMINISTRATOR,ADMIN,HEAD_OF_INSTITUTION,NON_TEACHING_STAFF,SECURITY_OFFICER"
  )
    .split(",")
    .map((r) => r.trim().toUpperCase())
    .filter(Boolean)
);

const FINANCE_ROLE_KEYWORDS = ["FINANCE", "BURSAR", "ACCOUNTS"];
const SECURITY_ROLE_KEYWORDS = ["SECURITY", "AUDIT"];

const FACE_LOGIN_EXCLUDED_ROLES = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "SYSTEM_DEVELOPER",
  "HEAD_OF_INSTITUTION",
  "ADMIN",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "ICT_MANAGER",
  "SYSTEM_ADMINISTRATOR",
  "TSC",
  "MOD"
]);

let configCache = null;

function normalizeRole(role = "") {
  return String(role || "").trim().toUpperCase();
}

function isMfaRequiredForRole(role) {
  const r = normalizeRole(role);
  if (!r) return false;
  if (MFA_REQUIRED_ROLES.has(r)) return true;
  if (FINANCE_ROLE_KEYWORDS.some((k) => r.includes(k))) return true;
  if (SECURITY_ROLE_KEYWORDS.some((k) => r.includes(k))) return true;
  return false;
}

function isFaceLoginEligibleRole(role) {
  const r = normalizeRole(role);
  if (!r || FACE_LOGIN_EXCLUDED_ROLES.has(r)) return false;
  return true;
}

async function ensureMfaTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS trusted_devices (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      device_fingerprint VARCHAR(128) NOT NULL,
      trusted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      geo_country VARCHAR(80) NULL,
      geo_city VARCHAR(120) NULL,
      last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
      user_agent VARCHAR(255) NULL,
      UNIQUE KEY uq_trusted_device (user_id, device_fingerprint),
      KEY idx_trusted_user (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS login_sessions (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      session_token_hash VARCHAR(128) NULL,
      geo_ip VARCHAR(64) NULL,
      geo_country VARCHAR(80) NULL,
      geo_city VARCHAR(120) NULL,
      device_fingerprint VARCHAR(128) NULL,
      mfa_verified TINYINT(1) DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_login_sessions_user (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

function extractDeviceFingerprint(req) {
  return String(
    req.headers["x-device-fingerprint"] ||
      req.body?.device_fingerprint ||
      req.body?.deviceFingerprint ||
      ""
  )
    .trim()
    .slice(0, 128);
}

function extractClientIp(req) {
  return String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "")
    .split(",")[0]
    .trim()
    .slice(0, 64);
}

async function registerTrustedDevice(userId, deviceFingerprint, { geoCountry = null, geoCity = null, userAgent = null } = {}) {
  await ensureMfaTables();
  const uid = Number(userId);
  const fp = String(deviceFingerprint || "").slice(0, 128);
  if (!uid || !fp) return { ok: false, error: "user_id and device_fingerprint required." };
  await query(
    `INSERT INTO trusted_devices (user_id, device_fingerprint, geo_country, geo_city, user_agent, trusted_at, last_seen)
     VALUES (?, ?, ?, ?, ?, NOW(), NOW())
     ON DUPLICATE KEY UPDATE last_seen = NOW(), geo_country = VALUES(geo_country), geo_city = VALUES(geo_city)`,
    [uid, fp, geoCountry, geoCity, userAgent ? String(userAgent).slice(0, 255) : null]
  );
  return { ok: true, user_id: uid, device_fingerprint: fp };
}

async function verifyDeviceTrust(userId, deviceFingerprint) {
  await ensureMfaTables();
  const uid = Number(userId);
  const fp = String(deviceFingerprint || "").slice(0, 128);
  if (!uid || !fp) return false;
  const [row] = await query(
    `SELECT id FROM trusted_devices WHERE user_id = ? AND device_fingerprint = ? LIMIT 1`,
    [uid, fp]
  ).catch(() => []);
  return Boolean(row?.id);
}

async function recordLoginGeo(userId, req, { mfaVerified = false, sessionTokenHash = null } = {}) {
  await ensureMfaTables();
  const uid = Number(userId);
  if (!uid) return null;
  const fp = extractDeviceFingerprint(req);
  const ip = extractClientIp(req);
  const geoCountry = String(req.body?.geo_country || req.headers["x-geo-country"] || "").slice(0, 80) || null;
  const geoCity = String(req.body?.geo_city || req.headers["x-geo-city"] || "").slice(0, 120) || null;
  const result = await query(
    `INSERT INTO login_sessions
      (user_id, session_token_hash, geo_ip, geo_country, geo_city, device_fingerprint, mfa_verified)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [uid, sessionTokenHash, ip, geoCountry, geoCity, fp || null, mfaVerified ? 1 : 0]
  );
  if (fp) {
    await query(`UPDATE trusted_devices SET last_seen = NOW() WHERE user_id = ? AND device_fingerprint = ?`, [uid, fp]).catch(
      () => {}
    );
  }
  return { session_id: result.insertId, geo_ip: ip, device_fingerprint: fp };
}

async function evaluatePostPasswordAuth(req, account) {
  const enabled = String(process.env.MFA_ENFORCEMENT_ENABLED || "true").toLowerCase() !== "false";
  const role = normalizeRole(account?.role || account?.payload?.role);
  const userId = Number(account?.payload?.id || account?.id || 0);
  const fp = extractDeviceFingerprint(req);
  const mfaRequired = enabled && isMfaRequiredForRole(role);
  const alwaysOtpRoles = new Set(["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"]);
  let deviceTrusted = false;
  if (userId && fp) {
    deviceTrusted = await verifyDeviceTrust(userId, fp);
  }
  const forceOtp =
    mfaRequired && (alwaysOtpRoles.has(role) || !deviceTrusted);
  await recordLoginGeo(userId, req, { mfaVerified: !forceOtp });
  return {
    mfa_required: mfaRequired,
    device_trusted: deviceTrusted,
    force_otp: forceOtp,
    role,
    user_id: userId,
    device_fingerprint: fp || null
  };
}

async function getMfaStatus(userId = null) {
  await ensureMfaTables();
  const roles = [...MFA_REQUIRED_ROLES];
  let devices = [];
  let sessions = [];
  if (userId) {
    devices = await query(
      `SELECT id, user_id, device_fingerprint, trusted_at, geo_country, geo_city, last_seen
       FROM trusted_devices WHERE user_id = ? ORDER BY last_seen DESC LIMIT 50`,
      [Number(userId)]
    ).catch(() => []);
    sessions = await query(
      `SELECT id, geo_ip, geo_country, geo_city, device_fingerprint, mfa_verified, created_at, last_seen
       FROM login_sessions WHERE user_id = ? ORDER BY id DESC LIMIT 20`,
      [Number(userId)]
    ).catch(() => []);
  }
  return {
    enabled: String(process.env.MFA_ENFORCEMENT_ENABLED || "true").toLowerCase() !== "false",
    required_roles: roles,
    isMfaRequiredForRole,
    trusted_devices: devices,
    recent_sessions: sessions
  };
}

function getEnforceConfig() {
  if (configCache) return configCache;
  configCache = {
    required_roles: [...MFA_REQUIRED_ROLES],
    finance_keywords: FINANCE_ROLE_KEYWORDS,
    security_keywords: SECURITY_ROLE_KEYWORDS,
    env_override: process.env.MFA_REQUIRED_ROLES || null
  };
  return configCache;
}

function updateEnforceConfig(patch = {}) {
  if (Array.isArray(patch.required_roles)) {
    MFA_REQUIRED_ROLES.clear();
    patch.required_roles.forEach((r) => MFA_REQUIRED_ROLES.add(normalizeRole(r)));
  }
  configCache = null;
  return getEnforceConfig();
}

async function listTrustedDevices({ userId = null, limit = 100 } = {}) {
  await ensureMfaTables();
  const lim = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const params = [];
  let where = "1=1";
  if (userId) {
    where += " AND user_id = ?";
    params.push(Number(userId));
  }
  return query(
    `SELECT id, user_id, device_fingerprint, trusted_at, geo_country, geo_city, last_seen, user_agent
     FROM trusted_devices WHERE ${where} ORDER BY last_seen DESC LIMIT ${lim}`,
    params
  ).catch(() => []);
}

module.exports = {
  isMfaRequiredForRole,
  isFaceLoginEligibleRole,
  registerTrustedDevice,
  verifyDeviceTrust,
  recordLoginGeo,
  evaluatePostPasswordAuth,
  ensureMfaTables,
  getMfaStatus,
  getEnforceConfig,
  updateEnforceConfig,
  listTrustedDevices,
  extractDeviceFingerprint,
  MFA_REQUIRED_ROLES,
  FACE_LOGIN_EXCLUDED_ROLES
};
