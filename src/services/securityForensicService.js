"use strict";

const { query } = require("../config/db");
const crypto = require("crypto");

const REDACT_HEADERS = new Set([
  "authorization",
  "cookie",
  "x-csrf-token",
  "x-api-key"
]);

let tableReady = false;

async function ensureForensicTable() {
  if (tableReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS security_forensic_captures (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      incident_code VARCHAR(64) NOT NULL,
      institution_id BIGINT UNSIGNED NULL,
      user_id BIGINT UNSIGNED NULL,
      user_role VARCHAR(80) NULL,
      ip_address VARCHAR(64) NULL,
      request_path VARCHAR(512) NULL,
      request_method VARCHAR(16) NULL,
      user_agent VARCHAR(512) NULL,
      headers_json JSON NULL,
      body_sha256 CHAR(64) NULL,
      event_type VARCHAR(80) NULL,
      severity VARCHAR(20) NULL,
      detail_json JSON NULL,
      captured_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_forensic_incident (incident_code),
      KEY idx_forensic_institution (institution_id, captured_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {});
  tableReady = true;
}

function sanitizeHeaders(headers = {}) {
  const out = {};
  Object.entries(headers || {}).forEach(([key, value]) => {
    const lower = String(key).toLowerCase();
    if (REDACT_HEADERS.has(lower)) {
      out[key] = "[REDACTED]";
    } else {
      out[key] = String(value || "").slice(0, 500);
    }
  });
  return out;
}

function hashBody(body) {
  try {
    const raw = body == null ? "" : typeof body === "string" ? body : JSON.stringify(body);
    return crypto.createHash("sha256").update(raw).digest("hex");
  } catch (_) {
    return null;
  }
}

function resolveRequestPath(req) {
  return String(req?.originalUrl || req?.url || req?.path || "").split("?")[0].slice(0, 512);
}

async function captureForensic(event = {}, req = null) {
  await ensureForensicTable();
  const incidentCode =
    String(event.incident_code || event.id || `FRC-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`).slice(
      0,
      64
    );
  const headers = req?.headers ? sanitizeHeaders(req.headers) : {};
  const bodySha = req?.body != null ? hashBody(req.body) : null;
  const ip =
    event.ip ||
    event.source_ip ||
    String(req?.headers?.["x-forwarded-for"] || req?.socket?.remoteAddress || "")
      .split(",")[0]
      .trim() ||
    null;

  const row = {
    incident_code: incidentCode,
    institution_id: Number(req?.user?.institution_id || event.institution_id || 0) || null,
    user_id: Number(req?.user?.id || event.user_id || 0) || null,
    user_role: req?.user?.role || event.user_role || null,
    ip_address: ip,
    request_path: resolveRequestPath(req),
    request_method: req?.method || null,
    user_agent: String(req?.headers?.["user-agent"] || "").slice(0, 512) || null,
    headers_json: JSON.stringify(headers),
    body_sha256: bodySha,
    event_type: String(event.type || event.action || "SECURITY_INCIDENT").slice(0, 80),
    severity: String(event.severity || "MEDIUM").toUpperCase().slice(0, 20),
    detail_json: JSON.stringify(event)
  };

  await query(
    `INSERT INTO security_forensic_captures
      (incident_code, institution_id, user_id, user_role, ip_address, request_path, request_method,
       user_agent, headers_json, body_sha256, event_type, severity, detail_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      row.incident_code,
      row.institution_id,
      row.user_id,
      row.user_role,
      row.ip_address,
      row.request_path,
      row.request_method,
      row.user_agent,
      row.headers_json,
      row.body_sha256,
      row.event_type,
      row.severity,
      row.detail_json
    ]
  ).catch(() => {});

  return { ok: true, incident_code: incidentCode };
}

async function listForensicCaptures({ limit = 50, institutionId = null } = {}) {
  await ensureForensicTable();
  const params = [];
  let sql = `SELECT id, incident_code, institution_id, user_id, user_role, ip_address, request_path,
                    request_method, event_type, severity, captured_at
             FROM security_forensic_captures`;
  if (institutionId) {
    sql += " WHERE institution_id = ?";
    params.push(Number(institutionId));
  }
  sql += " ORDER BY captured_at DESC LIMIT ?";
  params.push(Math.min(Math.max(Number(limit) || 50, 1), 200));
  return query(sql, params).catch(() => []);
}

module.exports = {
  ensureForensicTable,
  captureForensic,
  listForensicCaptures
};
