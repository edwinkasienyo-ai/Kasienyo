"use strict";

const dayjs = require("dayjs");
const { query } = require("../config/db");
const { dispatchSecurityAlert } = require("./securityAlertService");
const systemSecurityStateService = require("./systemSecurityStateService");
const {
  ensureLoginAttemptsTable,
  linkRecentFailuresToIncident,
  listAttemptsByIncident
} = require("./loginAttemptLogger");

const SCAN_INTERVAL_MS = Math.max(Number(process.env.THREAT_SCAN_INTERVAL_MS || 5 * 60 * 1000), 60_000);
const lastScanAt = { value: 0 };
const lastAlertKeys = new Map();

const THREAT_RULES = [
  {
    id: "BRUTE_FORCE",
    title: "Brute-force login pattern",
    severity: "HIGH",
    windowMinutes: 15,
    threshold: Number(process.env.THREAT_BRUTE_FORCE_THRESHOLD || 25),
    sql: `SELECT COUNT(*) AS total FROM login_attempts WHERE success = 0 AND created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`
  },
  {
    id: "MASS_DELETE",
    title: "Mass delete attempt pattern",
    severity: "CRITICAL",
    windowMinutes: 30,
    threshold: Number(process.env.THREAT_MASS_DELETE_THRESHOLD || 15),
    sql: `SELECT COUNT(*) AS total FROM activity_logs WHERE action LIKE '%DELETE%' AND created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`
  },
  {
    id: "PRIVILEGE_ESCALATION",
    title: "Privilege escalation attempt",
    severity: "HIGH",
    windowMinutes: 60,
    threshold: Number(process.env.THREAT_PRIV_ESC_THRESHOLD || 8),
    sql: `SELECT COUNT(*) AS total FROM activity_logs
          WHERE (action LIKE '%UNAUTHORIZED%' OR action LIKE '%FORBIDDEN%' OR action LIKE '%DENIED%')
            AND created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`
  },
  {
    id: "CROSS_TENANT",
    title: "Cross-tenant access attempt",
    severity: "CRITICAL",
    windowMinutes: 60,
    threshold: Number(process.env.THREAT_CROSS_TENANT_THRESHOLD || 3),
    sql: `SELECT COUNT(*) AS total FROM activity_logs
          WHERE action = 'CROSS_TENANT_ACCESS_DENIED'
            AND created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`
  },
  {
    id: "SMS_ABUSE",
    title: "Suspicious SMS volume",
    severity: "MEDIUM",
    windowMinutes: 60,
    threshold: Number(process.env.THREAT_SMS_VOLUME_THRESHOLD || 120),
    sql: `SELECT COUNT(*) AS total FROM sms_dispatch_log
          WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`
  },
  {
    id: "UNUSUAL_LOGIN_HOUR",
    title: "Unusual login activity (off-hours)",
    severity: "MEDIUM",
    windowMinutes: 120,
    threshold: Number(process.env.THREAT_OFFHOURS_LOGIN_THRESHOLD || 20),
    sql: `SELECT COUNT(*) AS total FROM activity_logs
          WHERE action IN ('LOGIN_SUCCESS', 'LOGIN_FAILED')
            AND (HOUR(created_at) < 5 OR HOUR(created_at) > 23)
            AND created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`
  },
  {
    id: "EXPORT_SPIKE",
    title: "Mass export activity spike",
    severity: "CRITICAL",
    windowMinutes: 30,
    threshold: Number(process.env.THREAT_EXPORT_SPIKE_THRESHOLD || 20),
    sql: `SELECT COUNT(*) AS total FROM activity_logs
          WHERE (action LIKE '%EXPORT%' OR action LIKE '%export%' OR entity_name LIKE '%export%')
            AND created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`
  }
];

const AUTO_FREEZE_RULES = new Set(["MASS_DELETE", "EXPORT_SPIKE"]);

function alertCooldownKey(ruleId) {
  return `threat:${ruleId}`;
}

function withinAlertCooldown(ruleId, minutes = 30) {
  const key = alertCooldownKey(ruleId);
  const last = lastAlertKeys.get(key);
  if (!last) return false;
  return Date.now() - last < minutes * 60 * 1000;
}

async function resolveDefaultInstitutionId() {
  const rows = await query(`SELECT id FROM institutions ORDER BY id ASC LIMIT 1`).catch(() => []);
  return Number(rows[0]?.id || 1);
}

async function recordThreatIncident({ rule, count, details = {} }) {
  const institutionId = await resolveDefaultInstitutionId();
  const incidentCode = `THR-${dayjs().format("YYYYMMDD-HHmmss")}-${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;
  const description = `${rule.title}: ${count} events in ${rule.windowMinutes} minutes.`;
  let linkedAttempts = [];
  if (rule.id === "BRUTE_FORCE") {
    await ensureLoginAttemptsTable().catch(() => {});
    await linkRecentFailuresToIncident({
      incidentId: incidentCode,
      windowMinutes: rule.windowMinutes
    }).catch(() => {});
    linkedAttempts = await listAttemptsByIncident(incidentCode, { limit: 50 }).catch(() => []);
  }
  const topIps = [...new Set(linkedAttempts.map((row) => row.ip_address).filter(Boolean))].slice(0, 5);
  const topUsers = [...new Set(linkedAttempts.map((row) => row.username).filter(Boolean))].slice(0, 5);
  const payloadDetails = {
    count,
    window_minutes: rule.windowMinutes,
    incident_id: incidentCode,
    top_ips: topIps,
    top_usernames: topUsers,
    sample_attempts: linkedAttempts.slice(0, 10),
    ...details
  };
  try {
    await query(
      `INSERT INTO system_security_incidents
        (institution_id, incident_code, incident_type, severity, status, title, description,
         affected_module, source_channel, details_json, detected_at, created_by_user_id)
       VALUES (?, ?, ?, ?, 'OPEN', ?, ?, 'security-audit', 'threat_monitor', ?, NOW(), NULL)`,
      [
        institutionId,
        incidentCode,
        rule.id,
        rule.severity,
        rule.title,
        description,
        JSON.stringify(payloadDetails)
      ]
    );
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[threat-monitor] incident insert failed:", err.message);
  }
  return { incidentCode, description, details: payloadDetails };
}

async function evaluateRule(rule) {
  const rows = await query(rule.sql, [rule.windowMinutes]).catch(() => [{ total: 0 }]);
  const count = Number(rows[0]?.total || 0);
  if (count < rule.threshold) {
    return { rule_id: rule.id, triggered: false, count, threshold: rule.threshold };
  }
  if (withinAlertCooldown(rule.id)) {
    return { rule_id: rule.id, triggered: true, suppressed: true, count, threshold: rule.threshold };
  }
  lastAlertKeys.set(alertCooldownKey(rule.id), Date.now());
  const incident = await recordThreatIncident({ rule, count });
  const message = [
    `IMIS Threat Monitor: ${rule.title}`,
    `Count: ${count} (threshold ${rule.threshold}) in ${rule.windowMinutes} min`,
    `Incident: ${incident.incidentCode}`,
    "Review Security → Threat Intelligence Monitor."
  ].join("\n");
  await dispatchSecurityAlert({
    subject: `IMIS Threat Alert — ${rule.id}`,
    message,
    institutionId: null
  });
  let auto_freeze = null;
  if (AUTO_FREEZE_RULES.has(rule.id) && rule.severity === "CRITICAL") {
    auto_freeze = systemSecurityStateService.updateSecurityState({
      read_only_mode: true,
      disable_exports: true,
      note: `Auto-freeze: threat rule ${rule.id}`
    });
  }
  return {
    rule_id: rule.id,
    triggered: true,
    count,
    threshold: rule.threshold,
    incident_code: incident.incidentCode,
    severity: rule.severity,
    auto_freeze_applied: Boolean(auto_freeze)
  };
}

async function evaluateRealtimeEvent(action, req = null) {
  const normalized = String(action || "").toUpperCase();
  const isDelete = normalized.includes("DELETE");
  const isExport = normalized.includes("EXPORT");
  if (!isDelete && !isExport) return { evaluated: false };

  const ruleId = isExport ? "EXPORT_SPIKE" : "MASS_DELETE";
  const rule = THREAT_RULES.find((r) => r.id === ruleId);
  if (!rule) return { evaluated: false };

  const result = await evaluateRule(rule);
  if (result.triggered && !result.suppressed && AUTO_FREEZE_RULES.has(ruleId)) {
    systemSecurityStateService.updateSecurityState({
      read_only_mode: true,
      disable_exports: true,
      note: `Auto-freeze: realtime ${ruleId}${req?.path ? ` @ ${req.path}` : ""}`
    });
  }
  return { evaluated: true, rule_id: ruleId, ...result };
}

async function runThreatScan({ force = false } = {}) {
  const now = Date.now();
  if (!force && lastScanAt.value && now - lastScanAt.value < SCAN_INTERVAL_MS) {
    return { skipped: true, next_scan_in_ms: SCAN_INTERVAL_MS - (now - lastScanAt.value) };
  }
  lastScanAt.value = now;
  const results = [];
  for (const rule of THREAT_RULES) {
    // eslint-disable-next-line no-await-in-loop
    results.push(await evaluateRule(rule));
  }
  return {
    scanned_at: new Date().toISOString(),
    interval_ms: SCAN_INTERVAL_MS,
    results,
    active_threats: results.filter((r) => r.triggered && !r.suppressed)
  };
}

async function listThreats({ status = "OPEN", limit = 100 } = {}) {
  const statusFilter = String(status || "").toUpperCase();
  const params = [];
  let where = "source_channel = 'threat_monitor' OR incident_type IN ('BRUTE_FORCE','MASS_DELETE','PRIVILEGE_ESCALATION','CROSS_TENANT','SMS_ABUSE','UNUSUAL_LOGIN_HOUR','EXPORT_SPIKE')";
  if (statusFilter) {
    where += " AND status = ?";
    params.push(statusFilter);
  }
  const rows = await query(
    `SELECT id, incident_code, incident_type, severity, status, title, description,
            details_json, detected_at, resolved_at, created_at
     FROM system_security_incidents
     WHERE ${where}
     ORDER BY detected_at DESC
     LIMIT ${Math.min(Math.max(Number(limit) || 100, 1), 500)}`,
    params
  ).catch(() => []);
  return (Array.isArray(rows) ? rows : []).map((row) => ({
    ...row,
    details_json: row.details_json ? (typeof row.details_json === "string" ? JSON.parse(row.details_json) : row.details_json) : null,
    acknowledged: String(row.status || "").toUpperCase() !== "OPEN"
  }));
}

async function acknowledgeThreat(incidentId, { notes = null, userId = null } = {}) {
  await query(
    `UPDATE system_security_incidents
     SET status = 'ACKNOWLEDGED', resolution_notes = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [notes || "Acknowledged via Threat Intelligence Monitor", incidentId]
  );
  return { id: incidentId, status: "ACKNOWLEDGED", acknowledged_by: userId };
}

let schedulerHandle = null;

function startThreatMonitorScheduler() {
  if (schedulerHandle) return;
  const enabled = String(process.env.THREAT_MONITOR_ENABLED || "true").toLowerCase() !== "false";
  if (!enabled) {
    // eslint-disable-next-line no-console
    console.log("[threat-monitor] Background scan disabled (THREAT_MONITOR_ENABLED=false).");
    return;
  }
  // Initial scan after startup delay
  setTimeout(() => {
    runThreatScan({ force: true }).catch((err) => {
      // eslint-disable-next-line no-console
      console.warn("[threat-monitor] initial scan failed:", err.message);
    });
  }, 15_000);
  schedulerHandle = setInterval(() => {
    runThreatScan({ force: true }).catch((err) => {
      // eslint-disable-next-line no-console
      console.warn("[threat-monitor] scan failed:", err.message);
    });
  }, SCAN_INTERVAL_MS);
  // eslint-disable-next-line no-console
  console.log(`[threat-monitor] Background scan every ${Math.round(SCAN_INTERVAL_MS / 1000)}s`);
}

function getAutoFreezeStatus() {
  const state = systemSecurityStateService.getSecurityState();
  const autoFrozen =
    state.read_only_mode &&
    state.disable_exports &&
    String(state.note || "").toLowerCase().includes("auto-freeze");
  return { auto_frozen: autoFrozen, security_state: state };
}

module.exports = {
  runThreatScan,
  listThreats,
  acknowledgeThreat,
  startThreatMonitorScheduler,
  evaluateRealtimeEvent,
  getAutoFreezeStatus,
  THREAT_RULES,
  AUTO_FREEZE_RULES
};
