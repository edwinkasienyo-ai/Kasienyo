"use strict";

const { query } = require("../config/db");
const tokenBlacklistService = require("./tokenBlacklistService");

function extractClientIp(req) {
  const forwarded = String(req?.headers?.["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req?.ip || req?.connection?.remoteAddress || null;
}

function extractDeviceFingerprint(req) {
  return String(req?.headers?.["x-device-fingerprint"] || req?.body?.device_fingerprint || "").slice(0, 128) || null;
}

async function ensureSessionTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS login_sessions (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      session_token_hash VARCHAR(128) DEFAULT NULL,
      geo_ip VARCHAR(64) DEFAULT NULL,
      geo_country VARCHAR(80) DEFAULT NULL,
      geo_city VARCHAR(120) DEFAULT NULL,
      device_fingerprint VARCHAR(128) DEFAULT NULL,
      mfa_verified TINYINT(1) DEFAULT 0,
      revoked_at DATETIME NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_login_sessions_user (user_id),
      KEY idx_login_sessions_active (revoked_at, last_seen)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  const cols = await query(`SHOW COLUMNS FROM login_sessions`).catch(() => []);
  if (!cols.some((c) => c.Field === "revoked_at")) {
    await query(`ALTER TABLE login_sessions ADD COLUMN revoked_at DATETIME NULL`).catch(() => {});
  }
}

async function createLoginSession(userId, req, { mfaVerified = false } = {}) {
  await ensureSessionTables();
  const uid = Number(userId);
  if (!uid) return null;
  const ip = extractClientIp(req);
  const fp = extractDeviceFingerprint(req);
  const geoCountry = String(req?.body?.geo_country || req?.headers?.["x-geo-country"] || "").slice(0, 80) || null;
  const geoCity = String(req?.body?.geo_city || req?.headers?.["x-geo-city"] || "").slice(0, 120) || null;
  const result = await query(
    `INSERT INTO login_sessions
      (user_id, session_token_hash, geo_ip, geo_country, geo_city, device_fingerprint, mfa_verified)
     VALUES (?, NULL, ?, ?, ?, ?, ?)`,
    [uid, ip, geoCountry, geoCity, fp || null, mfaVerified ? 1 : 0]
  );
  const sessionId = Number(result?.insertId || result?.insertid || 0);
  return { session_id: sessionId || null, geo_ip: ip, device_fingerprint: fp };
}

async function attachSessionToken(sessionId, token) {
  await ensureSessionTables();
  const id = Number(sessionId);
  if (!id || !token) return false;
  const hash = tokenBlacklistService.tokenHash(token);
  await query(`UPDATE login_sessions SET session_token_hash = ?, last_seen = NOW() WHERE id = ?`, [hash, id]);
  return true;
}

async function isSessionActive(sessionId) {
  const id = Number(sessionId);
  if (!id) return true;
  await ensureSessionTables();
  const [row] = await query(
    `SELECT id FROM login_sessions WHERE id = ? AND revoked_at IS NULL LIMIT 1`,
    [id]
  ).catch(() => []);
  return Boolean(row?.id);
}

async function touchSession(sessionId) {
  const id = Number(sessionId);
  if (!id) return;
  await query(`UPDATE login_sessions SET last_seen = NOW() WHERE id = ? AND revoked_at IS NULL`, [id]).catch(() => {});
}

async function listActiveSessions({ limit = 200 } = {}) {
  await ensureSessionTables();
  const lim = Math.min(Math.max(Number(limit) || 200, 1), 500);
  const rows = await query(
    `SELECT ls.id, ls.user_id, ls.geo_ip AS ip, ls.geo_country, ls.geo_city, ls.device_fingerprint,
            ls.mfa_verified, ls.created_at, ls.last_seen,
            u.username, u.role
     FROM login_sessions ls
     LEFT JOIN users u ON u.id = ls.user_id
     WHERE ls.revoked_at IS NULL
       AND ls.last_seen >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
     ORDER BY ls.last_seen DESC
     LIMIT ${lim}`
  ).catch(() => []);
  const byUser = {};
  rows.forEach((r) => {
    const uid = r.user_id;
    if (!byUser[uid]) byUser[uid] = [];
    byUser[uid].push(r.ip);
  });
  return rows.map((r) => {
    const ips = byUser[r.user_id] || [];
    const uniqueIps = [...new Set(ips.filter(Boolean))];
    const suspicious = uniqueIps.length > 1;
    const ageMs = Date.now() - new Date(r.created_at).getTime();
    const ageMin = Math.floor(ageMs / 60000);
    const ageH = Math.floor(ageMin / 60);
    const ageDisplay = ageH > 0 ? `${ageH}h ${ageMin % 60}m` : `${ageMin}m`;
    return {
      id: r.id,
      user_id: r.user_id,
      username: r.username || `#${r.user_id}`,
      role: r.role || "—",
      ip: r.ip || "—",
      location: [r.geo_city, r.geo_country].filter(Boolean).join(", ") || "Unknown",
      device: r.device_fingerprint ? r.device_fingerprint.slice(0, 12) + "…" : "—",
      login_time: r.created_at,
      last_seen: r.last_seen,
      age: ageDisplay,
      mfa_verified: Boolean(r.mfa_verified),
      suspicious,
      flagged: suspicious
    };
  });
}

async function killSession(sessionId, actorUserId = null) {
  await ensureSessionTables();
  const id = Number(sessionId);
  if (!id) return { ok: false, error: "Invalid session id." };
  const [row] = await query(
    `SELECT id, user_id, session_token_hash FROM login_sessions WHERE id = ? AND revoked_at IS NULL`,
    [id]
  ).catch(() => []);
  if (!row) return { ok: false, error: "Session not found or already terminated." };
  await query(`UPDATE login_sessions SET revoked_at = NOW() WHERE id = ?`, [id]);
  if (row.session_token_hash) {
    await tokenBlacklistService.blacklistTokenHash(row.session_token_hash, 86400).catch(() => {});
  }
  return { ok: true, session_id: id, user_id: row.user_id, killed_by: actorUserId };
}

async function killAllSessionsExcept(currentSessionId = null, actorUserId = null) {
  await ensureSessionTables();
  const rows = await query(
    `SELECT id, session_token_hash FROM login_sessions WHERE revoked_at IS NULL${currentSessionId ? " AND id != ?" : ""}`,
    currentSessionId ? [Number(currentSessionId)] : []
  ).catch(() => []);
  if (currentSessionId) {
    await query(`UPDATE login_sessions SET revoked_at = NOW() WHERE revoked_at IS NULL AND id != ?`, [
      Number(currentSessionId)
    ]);
  } else {
    await query(`UPDATE login_sessions SET revoked_at = NOW() WHERE revoked_at IS NULL`);
  }
  for (const row of rows) {
    if (row.session_token_hash) {
      // eslint-disable-next-line no-await-in-loop
      await tokenBlacklistService.blacklistTokenHash(row.session_token_hash, 86400).catch(() => {});
    }
  }
  return { ok: true, killed_by: actorUserId, count: rows.length };
}

async function getSessionStats() {
  const sessions = await listActiveSessions({ limit: 500 });
  return {
    active_count: sessions.length,
    suspicious_count: sessions.filter((s) => s.suspicious).length,
    idle_timeout_minutes: Number(process.env.SESSION_IDLE_TIMEOUT_MINUTES || 30)
  };
}

module.exports = {
  ensureSessionTables,
  createLoginSession,
  attachSessionToken,
  isSessionActive,
  touchSession,
  listActiveSessions,
  killSession,
  killAllSessionsExcept,
  getSessionStats
};
