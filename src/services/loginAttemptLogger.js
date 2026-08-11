"use strict";

const crypto = require("crypto");
const { query } = require("../config/db");
const geo = require("./geoLocationService");

const FAILURE_REASONS = new Set([
  "success",
  "unknown_username",
  "wrong_password",
  "wrong_otp",
  "otp_expired",
  "account_locked",
  "account_inactive",
  "wrong_institution_code",
  "rate_limited"
]);

const FAILURE_REASON_LABELS = {
  success: "Successful login",
  unknown_username: "Unknown username",
  wrong_password: "Wrong password",
  wrong_otp: "Wrong OTP",
  otp_expired: "OTP expired",
  account_locked: "Account locked",
  account_inactive: "Account inactive",
  wrong_institution_code: "Wrong institution code",
  rate_limited: "Rate limited"
};

let tableReady = false;

async function ensureLoginAttemptsTable() {
  if (tableReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS login_attempts (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(100) NULL,
      institution_id BIGINT UNSIGNED NULL,
      institution_code VARCHAR(20) NULL,
      attempted_role VARCHAR(50) NULL,
      ip_address VARCHAR(64) NULL,
      user_agent VARCHAR(512) NULL,
      success TINYINT(1) NOT NULL DEFAULT 0,
      failure_reason ENUM(
        'success',
        'unknown_username',
        'wrong_password',
        'wrong_otp',
        'otp_expired',
        'account_locked',
        'account_inactive',
        'wrong_institution_code',
        'rate_limited'
      ) NOT NULL DEFAULT 'unknown_username',
      otp_method VARCHAR(20) NULL,
      country VARCHAR(2) NULL,
      city VARCHAR(100) NULL,
      is_threat_flagged TINYINT(1) NOT NULL DEFAULT 0,
      incident_id VARCHAR(50) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_created (created_at),
      INDEX idx_incident (incident_id),
      INDEX idx_inst_created (institution_id, created_at),
      INDEX idx_inst_code_created (institution_code, created_at),
      INDEX idx_ip_created (ip_address, created_at),
      INDEX idx_username_created (username, created_at),
      INDEX idx_success_created (success, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  tableReady = true;
}

function resolveClientMeta(req) {
  const ip = String(req?.headers?.["x-forwarded-for"] || req?.ip || req?.socket?.remoteAddress || "")
    .split(",")[0]
    .trim();
  const ua = String(req?.headers?.["user-agent"] || "").slice(0, 512);
  return { ip_address: ip || null, user_agent: ua || null };
}

function normalizeFailureReason(reason) {
  const value = String(reason || "unknown_username").toLowerCase();
  return FAILURE_REASONS.has(value) ? value : "unknown_username";
}

function humanizeFailureReason(reason) {
  return FAILURE_REASON_LABELS[normalizeFailureReason(reason)] || String(reason || "Login failed");
}

function mapAuditReasonToFailureReason(reason = "", field = "") {
  const normalizedReason = String(reason || "").toUpperCase();
  const normalizedField = String(field || "").toLowerCase();
  if (normalizedReason === "INVALID_INSTITUTION_CODE") return "wrong_institution_code";
  if (normalizedReason === "MISSING_CREDENTIALS") return "unknown_username";
  if (normalizedReason === "ACCOUNT_TEMPORARILY_LOCKED" || normalizedReason === "ACCOUNT_LOCKED") {
    return "account_locked";
  }
  if (normalizedReason === "PASSWORD_EXPIRED") return "account_inactive";
  if (normalizedReason === "INSTITUTION_INACTIVE") return "account_inactive";
  if (normalizedReason === "OTP_VERIFY_FAILED" || normalizedReason === "MALFORMED_OR_INVALID_STORED_SESSION") {
    return "wrong_otp";
  }
  if (normalizedReason === "OTP_EXPIRED") return "otp_expired";
  if (normalizedReason === "RATE_LIMITED") return "rate_limited";
  if (normalizedReason === "INVALID_CREDENTIALS") {
    if (normalizedField === "institution_code") return "wrong_institution_code";
    if (normalizedField === "username") return "unknown_username";
    if (normalizedField === "password") return "wrong_password";
    return "wrong_password";
  }
  return "unknown_username";
}

async function recordAttempt({
  username,
  institution_id = null,
  institution_code,
  attempted_role,
  success,
  failure_reason,
  otp_method,
  ip_address,
  user_agent,
  incident_id = null
}) {
  await ensureLoginAttemptsTable();
  const normalizedSuccess = success ? 1 : 0;
  const normalizedReason = normalizedSuccess ? "success" : normalizeFailureReason(failure_reason);
  const { country, city } = geo.lookup(ip_address);
  const resolvedIncidentId =
    incident_id ||
    (normalizedSuccess
      ? null
      : `THR-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString("hex")}`);

  await query(
    `INSERT INTO login_attempts
      (username, institution_id, institution_code, attempted_role, ip_address, user_agent,
       success, failure_reason, otp_method, country, city, incident_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [
      username || null,
      institution_id ? Number(institution_id) : null,
      institution_code || null,
      attempted_role || null,
      ip_address || null,
      user_agent || null,
      normalizedSuccess,
      normalizedReason,
      otp_method || null,
      country,
      city,
      resolvedIncidentId
    ]
  );
  return resolvedIncidentId;
}

async function logLoginAttemptFromReq(req, details = {}) {
  const meta = resolveClientMeta(req);
  try {
    return await recordAttempt({ ...meta, ...details });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("[login-attempts] CRITICAL: failed to record login attempt:", err.message);
    throw err;
  }
}

async function linkRecentFailuresToIncident({ incidentId, windowMinutes = 15 }) {
  if (!incidentId) return { updated: 0 };
  await ensureLoginAttemptsTable();
  const result = await query(
    `UPDATE login_attempts
     SET incident_id = ?, is_threat_flagged = 1
     WHERE success = 0
       AND created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
    [incidentId, Math.max(Number(windowMinutes) || 15, 1)]
  );
  return { updated: Number(result?.affectedRows || 0) };
}

async function listAttemptsByIncident(incidentId, { limit = 200 } = {}) {
  if (!incidentId) return [];
  await ensureLoginAttemptsTable();
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const safeLimit = Math.min(Math.max(Number(limit) || 200, 1), 500);
  const rows = await query(
    `SELECT username, attempted_role, institution_code, ip_address, country, city,
            failure_reason, otp_method, success, created_at, incident_id
     FROM login_attempts
     WHERE incident_id = ?
     ORDER BY created_at DESC
     LIMIT ${safeLimit}`,
    [String(incidentId)]
  );
  return (Array.isArray(rows) ? rows : []).map((row) => ({
    ...row,
    failure_reason_label: humanizeFailureReason(row.failure_reason),
    location: [row.city, row.country].filter(Boolean).join(", ") || null
  }));
}

async function listLoginAttempts({
  institutionId = null,
  institutionCode = null,
  success = null,
  username = "",
  ip = "",
  from = "",
  to = "",
  limit = 100
} = {}) {
  await ensureLoginAttemptsTable();
  const params = [];
  const clauses = [];
  if (institutionId) {
    clauses.push("(institution_id = ? OR UPPER(institution_code) = ?)");
    params.push(Number(institutionId), String(institutionCode || "").toUpperCase());
  } else if (institutionCode) {
    clauses.push("UPPER(institution_code) = ?");
    params.push(String(institutionCode).toUpperCase());
  }
  if (success === true || success === 1 || success === "1") {
    clauses.push("success = 1");
  } else if (success === false || success === 0 || success === "0") {
    clauses.push("success = 0");
  }
  const usernameFilter = String(username || "").trim();
  if (usernameFilter) {
    clauses.push("UPPER(username) LIKE ?");
    params.push(`%${usernameFilter.toUpperCase()}%`);
  }
  const ipFilter = String(ip || "").trim();
  if (ipFilter) {
    clauses.push("ip_address LIKE ?");
    params.push(`%${ipFilter}%`);
  }
  const fromFilter = String(from || "").trim();
  if (fromFilter) {
    clauses.push("created_at >= ?");
    params.push(fromFilter);
  }
  const toFilter = String(to || "").trim();
  if (toFilter) {
    clauses.push("created_at <= ?");
    params.push(toFilter);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const rows = await query(
    `SELECT id, username, attempted_role, institution_code, institution_id, ip_address, country, city,
            failure_reason, otp_method, success, incident_id, created_at
     FROM login_attempts
     ${where}
     ORDER BY created_at DESC
     LIMIT ${safeLimit}`,
    params
  );
  return (Array.isArray(rows) ? rows : []).map((row) => ({
    id: row.id,
    username: row.username,
    attempted_role: row.attempted_role,
    institution_code: row.institution_code,
    ip_address: row.ip_address,
    country: row.country,
    city: row.city,
    geo_city: row.city,
    geo_country: row.country,
    location: [row.city, row.country].filter(Boolean).join(", ") || null,
    failure_reason: humanizeFailureReason(row.failure_reason),
    failure_reason_code: row.failure_reason,
    otp_method: row.otp_method,
    success: Number(row.success) === 1,
    incident_id: row.incident_id,
    attempted_at: row.created_at,
    created_at: row.created_at
  }));
}

module.exports = {
  ensureLoginAttemptsTable,
  resolveClientMeta,
  recordAttempt,
  logLoginAttemptFromReq,
  mapAuditReasonToFailureReason,
  humanizeFailureReason,
  linkRecentFailuresToIncident,
  listAttemptsByIncident,
  listLoginAttempts,
  FAILURE_REASON_LABELS
};
