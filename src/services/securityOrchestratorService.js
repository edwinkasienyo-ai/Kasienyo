"use strict";

const { EventEmitter } = require("events");
const { query } = require("../config/db");
const auditLedger = require("./securityAuditLedgerService");
const sessionService = require("./securitySessionService");
const systemSecurityStateService = require("./systemSecurityStateService");
const threatMonitorService = require("./threatMonitorService");
const { listAttemptsByIncident, ensureLoginAttemptsTable } = require("./loginAttemptLogger");
const { dispatchSecurityAlert } = require("./securityAlertService");
const forensicService = require("./securityForensicService");

const bus = new EventEmitter();
bus.setMaxListeners(100);

const blockedIps = new Map();
const threatFeed = [];
const MAX_FEED = 200;

const SEVERITY_WEIGHT = { LOW: 1, MEDIUM: 3, HIGH: 7, CRITICAL: 15 };

const RULES = [
  { id: "BRUTE_FORCE", match: (e) => e.type === "BRUTE_FORCE", action: "BLOCK_IP", severity: "HIGH" },
  { id: "CRITICAL_THREAT", match: (e) => e.severity === "CRITICAL", action: "LOCKDOWN", level: 3 },
  { id: "HIGH_THREAT", match: (e) => e.severity === "HIGH", action: "BLOCK_IP" },
  { id: "SESSION_HIJACK", match: (e) => e.type === "SESSION_HIJACK", action: "KILL_SESSION" },
  { id: "API_ABUSE", match: (e) => e.type === "API_ABUSE", action: "BLOCK_IP", severity: "HIGH" }
];

async function ensureBlockedIpTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS security_blocked_ips (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      ip_address VARCHAR(64) NOT NULL,
      reason VARCHAR(255) NULL,
      blocked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      blocked_by BIGINT UNSIGNED NULL,
      expires_at DATETIME NULL,
      UNIQUE KEY uq_blocked_ip (ip_address)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

function evaluateEvent(event) {
  for (const rule of RULES) {
    if (rule.match(event)) {
      return { action: rule.action, level: rule.level, rule_id: rule.id };
    }
  }
  if (event.severity === "MEDIUM") return { action: "ALERT", rule_id: "MEDIUM_ALERT" };
  return { action: "LOG", rule_id: "LOG_ONLY" };
}

function pushThreat(entry) {
  threatFeed.unshift(entry);
  if (threatFeed.length > MAX_FEED) threatFeed.pop();
  bus.emit("threat", entry);
  return entry;
}

async function blockIp(ip, reason = "", actor = null) {
  if (!ip) return { ok: false };
  await ensureBlockedIpTable();
  blockedIps.set(ip, { reason, blocked_at: new Date().toISOString(), actor });
  await query(
    `INSERT INTO security_blocked_ips (ip_address, reason, blocked_by) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE reason = VALUES(reason), blocked_at = NOW()`,
    [ip, reason, actor?.id || null]
  ).catch(() => {});
  return { ok: true, ip };
}

async function handleEvent(event, req = null) {
  const normalized = {
    id: event.id || `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: event.type || event.action || "UNKNOWN",
    severity: String(event.severity || "LOW").toUpperCase(),
    ip: event.ip || event.source_ip || "",
    sessionId: event.sessionId || event.session_id || null,
    source: event.source || "system",
    message: event.message || event.title || "",
    timestamp: event.timestamp || new Date().toISOString()
  };

  await auditLedger.logAuditEntry({
    institutionId: req?.user?.institution_id,
    userId: req?.user?.id || event.userId,
    userRole: req?.user?.role || event.userRole || "",
    action: normalized.type,
    resource: event.resource || `security/${normalized.type}`,
    ip: normalized.ip || (req ? String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim() : ""),
    userAgent: req?.headers?.["user-agent"] || "",
    result: event.result || "SUCCESS",
    severity: normalized.severity,
    detail: event
  });

  const response = evaluateEvent(normalized);
  if (normalized.severity === "HIGH" || normalized.severity === "CRITICAL") {
    await forensicService
      .captureForensic(
        {
          ...normalized,
          incident_code: normalized.id,
          response_action: response.action
        },
        req
      )
      .catch(() => {});
  }
  switch (response.action) {
    case "BLOCK_IP":
      if (normalized.ip) await blockIp(normalized.ip, normalized.message, req?.user);
      break;
    case "KILL_SESSION":
      if (normalized.sessionId) await sessionService.killSession(normalized.sessionId, req?.user?.id);
      break;
    case "LOCKDOWN":
      systemSecurityStateService.updateSecurityState(
        {
          read_only_mode: response.level >= 1,
          lock_system: response.level >= 2,
          freeze_database: response.level >= 3,
          disable_apis: response.level >= 3,
          disable_exports: response.level >= 4,
          recovery_mode: response.level >= 4,
          note: `Auto-lockdown: ${normalized.type}`
        },
        req?.user
      );
      await dispatchSecurityAlert({
        subject: `IMIS Auto-Lockdown — ${normalized.severity}`,
        message: `Automatic lockdown triggered.\nType: ${normalized.type}\nSeverity: ${normalized.severity}\nIP: ${normalized.ip || "—"}`,
        institutionId: req?.user?.institution_id
      }).catch(() => {});
      break;
    case "ALERT":
      await dispatchSecurityAlert({
        subject: `IMIS Security Alert — ${normalized.type}`,
        message: normalized.message || normalized.type,
        institutionId: req?.user?.institution_id
      }).catch(() => {});
      break;
    default:
      break;
  }

  pushThreat({ ...normalized, response_action: response.action });
  bus.emit("event", { event: normalized, response });
  return { event: normalized, response };
}

async function listBlockedIps() {
  await ensureBlockedIpTable();
  const rows = await query(
    `SELECT ip_address AS ip, reason, blocked_at FROM security_blocked_ips ORDER BY blocked_at DESC LIMIT 100`
  ).catch(() => []);
  return rows.length ? rows : [...blockedIps.entries()].map(([ip, v]) => ({ ip, reason: v.reason, blocked_at: v.blocked_at }));
}

function getThreatFeed(limit = 50) {
  return threatFeed.slice(0, limit);
}

async function buildThreatFeedFromDb() {
  const items = [];
  try {
    const incidents = await threatMonitorService.listThreats({ status: "OPEN", limit: 30 });
    incidents.forEach((t) => {
      const details = t.details_json || {};
      items.push({
        id: t.incident_code || `inc-${t.id}`,
        incident_id: t.incident_code || details.incident_id || null,
        type: t.incident_type || t.title,
        severity: String(t.severity || "MEDIUM").toUpperCase(),
        message: t.title || t.description,
        description: t.description || "",
        ip: details.top_ips?.[0] || details.ip || "",
        top_ips: details.top_ips || [],
        top_usernames: details.top_usernames || [],
        attempt_count: details.count || null,
        timestamp: t.detected_at || t.created_at,
        status: t.status,
        source: "threat_monitor",
        expandable: true
      });
    });
  } catch (_) {
    /* optional */
  }
  try {
    await ensureLoginAttemptsTable().catch(() => {});
    const fails = await query(
      `SELECT ip_address,
              COUNT(*) AS n,
              MAX(created_at) AS last_at,
              GROUP_CONCAT(DISTINCT username ORDER BY created_at DESC SEPARATOR ', ') AS usernames
       FROM login_attempts
       WHERE success = 0
         AND created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
         AND ip_address IS NOT NULL AND ip_address <> ''
       GROUP BY ip_address
       HAVING n >= 3
       ORDER BY n DESC
       LIMIT 10`
    );
    fails.forEach((f) => {
      items.push({
        id: `fail-${f.ip_address}`,
        incident_id: null,
        type: "FAILED_LOGIN",
        severity: f.n >= 5 ? "HIGH" : "LOW",
        message: `Failed login ×${f.n}`,
        ip: f.ip_address,
        username: String(f.usernames || "").split(",")[0] || null,
        timestamp: f.last_at,
        source: "login_attempts",
        expandable: false
      });
    });
  } catch (_) {
    /* optional */
  }
  items.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  return items.slice(0, 50);
}

async function getThreatAttempts(incidentId) {
  if (!incidentId) return [];
  const fromIncidents = await listAttemptsByIncident(incidentId, { limit: 200 });
  if (fromIncidents.length) return fromIncidents;
  return listAttemptsByIncident(String(incidentId).replace(/^inc-/, ""), { limit: 200 });
}

function computeThreatScore(threats = []) {
  if (!threats.length) return { score: 0, level: "SECURE" };
  const total = threats.reduce((sum, t) => sum + (SEVERITY_WEIGHT[String(t.severity).toUpperCase()] || 1), 0);
  const score = Math.min(100, total * 3);
  let level = "LOW";
  if (score >= 70) level = "CRITICAL";
  else if (score >= 45) level = "HIGH";
  else if (score >= 20) level = "MEDIUM";
  return { score, level };
}

function getSystemStatus() {
  const state = systemSecurityStateService.getSecurityState();
  if (state.lock_system || state.freeze_database) return "LOCKED DOWN";
  if (state.read_only_mode) return "RESTRICTED";
  return "SECURE";
}

module.exports = {
  bus,
  handleEvent,
  evaluateEvent,
  blockIp,
  listBlockedIps,
  getThreatFeed,
  buildThreatFeedFromDb,
  getThreatAttempts,
  computeThreatScore,
  getSystemStatus,
  pushThreat
};
