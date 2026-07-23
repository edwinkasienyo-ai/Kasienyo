"use strict";

const crypto = require("crypto");
const { query } = require("../config/db");

const GENESIS_HASH = "0000000000000000000000000000000000000000000000000000000000000000";

async function ensureAuditLedgerColumns() {
  await query(`
    CREATE TABLE IF NOT EXISTS security_audit_immutable (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NULL,
      actor_user_id BIGINT UNSIGNED NULL,
      actor_role VARCHAR(80) NULL,
      module_key VARCHAR(120) NULL,
      action VARCHAR(80) NOT NULL,
      entity_type VARCHAR(80) NULL,
      entity_id BIGINT UNSIGNED NULL,
      ip_address VARCHAR(64) NULL,
      user_agent VARCHAR(255) NULL,
      old_value_json JSON NULL,
      new_value_json JSON NULL,
      detail_json JSON NULL,
      resource VARCHAR(255) NULL,
      result VARCHAR(20) NULL DEFAULT 'SUCCESS',
      severity VARCHAR(20) NULL DEFAULT 'LOW',
      prev_hash VARCHAR(64) NULL,
      entry_hash VARCHAR(64) NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_sec_audit_created (created_at),
      KEY idx_sec_audit_actor (actor_user_id),
      KEY idx_sec_audit_action (action)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  const cols = await query(`SHOW COLUMNS FROM security_audit_immutable`).catch(() => []);
  const names = new Set(cols.map((c) => c.Field));
  const alters = [];
  if (!names.has("resource")) alters.push("ADD COLUMN resource VARCHAR(255) NULL");
  if (!names.has("result")) alters.push("ADD COLUMN result VARCHAR(20) NULL DEFAULT 'SUCCESS'");
  if (!names.has("severity")) alters.push("ADD COLUMN severity VARCHAR(20) NULL DEFAULT 'LOW'");
  if (!names.has("prev_hash")) alters.push("ADD COLUMN prev_hash VARCHAR(64) NULL");
  if (!names.has("entry_hash")) alters.push("ADD COLUMN entry_hash VARCHAR(64) NULL");
  if (alters.length) {
    await query(`ALTER TABLE security_audit_immutable ${alters.join(", ")}`).catch(() => {});
  }
}

function computeEntryHash(payload) {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

async function getLastHash() {
  const rows = await query(
    `SELECT entry_hash FROM security_audit_immutable WHERE entry_hash IS NOT NULL ORDER BY id DESC LIMIT 1`
  ).catch(() => []);
  return rows[0]?.entry_hash || GENESIS_HASH;
}

async function logAuditEntry({
  institutionId = null,
  userId = null,
  userRole = "",
  action,
  resource = "",
  ip = "",
  userAgent = "",
  result = "SUCCESS",
  severity = "LOW",
  detail = {}
}) {
  await ensureAuditLedgerColumns();
  const prevHash = await getLastHash();
  const timestamp = new Date().toISOString();
  const core = {
    timestamp,
    userId: Number(userId) || null,
    userRole: String(userRole || ""),
    action: String(action || "UNKNOWN"),
    resource: String(resource || ""),
    ip: String(ip || "").slice(0, 64),
    result: String(result || "SUCCESS"),
    severity: String(severity || "LOW"),
    prevHash
  };
  const entryHash = computeEntryHash(core);
  const insert = await query(
    `INSERT INTO security_audit_immutable
      (institution_id, actor_user_id, actor_role, module_key, action, detail_json, ip_address, user_agent,
       resource, result, severity, prev_hash, entry_hash, created_at)
     VALUES (?, ?, ?, 'security-v527', ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [
      institutionId ? Number(institutionId) : null,
      userId ? Number(userId) : null,
      String(userRole || ""),
      String(action || "UNKNOWN"),
      JSON.stringify({ ...detail, timestamp }),
      String(ip || "").slice(0, 64),
      String(userAgent || "").slice(0, 255),
      String(resource || "").slice(0, 255),
      String(result || "SUCCESS"),
      String(severity || "LOW"),
      prevHash,
      entryHash
    ]
  );
  return { id: insert.insertId, ...core, hash: entryHash };
}

async function listAuditEntries({ limit = 100, action = "", severity = "", userId = null, ip = "", from = "", to = "" } = {}) {
  await ensureAuditLedgerColumns();
  const params = [];
  const clauses = ["1=1"];
  if (action) {
    clauses.push("action LIKE ?");
    params.push(`%${action}%`);
  }
  if (severity) {
    clauses.push("severity = ?");
    params.push(String(severity).toUpperCase());
  }
  if (userId) {
    clauses.push("actor_user_id = ?");
    params.push(Number(userId));
  }
  if (ip) {
    clauses.push("ip_address LIKE ?");
    params.push(`%${ip}%`);
  }
  if (from) {
    clauses.push("created_at >= ?");
    params.push(from);
  }
  if (to) {
    clauses.push("created_at <= ?");
    params.push(to);
  }
  const lim = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const rows = await query(
    `SELECT id, institution_id, actor_user_id AS userId, actor_role AS userRole, action, resource,
            ip_address AS ip, user_agent AS userAgent, result, severity, prev_hash AS prevHash,
            entry_hash AS hash, detail_json, created_at AS timestamp
     FROM security_audit_immutable
     WHERE ${clauses.join(" AND ")}
     ORDER BY id DESC LIMIT ${lim}`,
    params
  ).catch(() => []);
  return rows.map((r) => ({
    ...r,
    detail: typeof r.detail_json === "string" ? JSON.parse(r.detail_json) : r.detail_json
  }));
}

async function verifyHashChain(limit = 500) {
  await ensureAuditLedgerColumns();
  const rows = await query(
    `SELECT id, action, actor_user_id, actor_role, resource, ip_address, result, severity,
            prev_hash, entry_hash, detail_json, created_at
     FROM security_audit_immutable
     WHERE entry_hash IS NOT NULL
     ORDER BY id ASC LIMIT ${Math.min(limit, 2000)}`
  ).catch(() => []);
  if (!rows.length) {
    return { intact: true, verified_at: new Date().toISOString(), entries_checked: 0, broken_at: null };
  }
  let expectedPrev = GENESIS_HASH;
  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      return {
        intact: false,
        verified_at: new Date().toISOString(),
        entries_checked: rows.indexOf(row),
        broken_at: row.id,
        expected_prev: expectedPrev,
        found_prev: row.prev_hash
      };
    }
    let detail = {};
    try {
      detail = typeof row.detail_json === "string" ? JSON.parse(row.detail_json) : row.detail_json || {};
    } catch (_) {
      detail = {};
    }
    const core = {
      timestamp: detail.timestamp || new Date(row.created_at).toISOString(),
      userId: Number(row.actor_user_id) || null,
      userRole: String(row.actor_role || ""),
      action: String(row.action || ""),
      resource: String(row.resource || ""),
      ip: String(row.ip_address || ""),
      result: String(row.result || "SUCCESS"),
      severity: String(row.severity || "LOW"),
      prevHash: row.prev_hash
    };
    const expectedHash = computeEntryHash(core);
    if (expectedHash !== row.entry_hash) {
      return {
        intact: false,
        verified_at: new Date().toISOString(),
        entries_checked: rows.indexOf(row),
        broken_at: row.id,
        reason: "hash_mismatch"
      };
    }
    expectedPrev = row.entry_hash;
  }
  return {
    intact: true,
    verified_at: new Date().toISOString(),
    entries_checked: rows.length,
    broken_at: null,
    last_hash: expectedPrev
  };
}

async function getAuditStats() {
  await ensureAuditLedgerColumns();
  const [countRow] = await query(`SELECT COUNT(*) AS n FROM security_audit_immutable`).catch(() => [{ n: 0 }]);
  const retentionDays = Number(process.env.SECURITY_AUDIT_RETENTION_DAYS || 180);
  return {
    total_entries: Number(countRow?.n || 0),
    retention_days: retentionDays
  };
}

module.exports = {
  GENESIS_HASH,
  ensureAuditLedgerColumns,
  logAuditEntry,
  listAuditEntries,
  verifyHashChain,
  getAuditStats,
  computeEntryHash
};
