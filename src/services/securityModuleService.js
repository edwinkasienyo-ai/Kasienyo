"use strict";

const { getBackupStatus, runFullBackup } = require("./backupService");
const threatMonitorService = require("./threatMonitorService");
const systemSecurityStateService = require("./systemSecurityStateService");
const auditLedger = require("./securityAuditLedgerService");
const sessionService = require("./securitySessionService");
const complianceService = require("./securityComplianceService");
const orchestrator = require("./securityOrchestratorService");
const securityScanService = require("./securityScanService");

const INTRUSION_RULES = [
  { id: "brute-force", label: "Brute Force", enabled: true, description: ">5 fails in 60s = auto-block" },
  { id: "impossible-travel", label: "Impossible Travel", enabled: true, description: "Login from distant geo in short window" },
  { id: "token-abuse", label: "Token Abuse", enabled: true, description: ">100 requests/min from same token" },
  { id: "priv-escalation", label: "Privilege Escalation", enabled: true, description: "Role changes outside workflow" },
  { id: "geo-block", label: "Geo-Block", enabled: false, description: "Country whitelist/blacklist" },
  { id: "device-fingerprint", label: "Device Fingerprint", enabled: true, description: "Flag unknown devices for known users" }
];

const HASH_CHAIN_CACHE_MS = Math.max(Number(process.env.SECURITY_HASH_CHAIN_CACHE_MS || 300_000), 60_000);
let hashChainCache = { at: 0, result: null };

async function getIntegritySnapshot(limit = 200) {
  const now = Date.now();
  if (hashChainCache.result && now - hashChainCache.at < HASH_CHAIN_CACHE_MS) {
    return hashChainCache.result;
  }
  const result = await auditLedger.verifyHashChain(limit);
  hashChainCache = { at: now, result };
  return result;
}

async function getDashboardSummary() {
  const [threats, blocked, sessions, backup, integrity, auditStats] = await Promise.all([
    orchestrator.buildThreatFeedFromDb(),
    orchestrator.listBlockedIps(),
    sessionService.getSessionStats(),
    Promise.resolve(getBackupStatus()),
    getIntegritySnapshot(200),
    auditLedger.getAuditStats()
  ]);

  let compliance = complianceService.getLastComplianceResult();
  if (!compliance) {
    compliance = await complianceService.checkPolicyViolations({ backupStatus: backup });
  }

  const { score: threatScore, level: threatLevel } = orchestrator.computeThreatScore(threats);
  const state = systemSecurityStateService.getSecurityState();
  const systemStatus = orchestrator.getSystemStatus();

  const backupAge = backup.last_backup?.completed_at
    ? Math.round((Date.now() - Date.parse(backup.last_backup.completed_at)) / 3600000)
    : null;

  const securityScore = Math.round(
    (100 - threatScore * 0.4 + compliance.score * 0.3 + (integrity.intact ? 10 : 0) + (backupAge !== null && backupAge < 24 ? 10 : 0)) / 1.5
  );

  const scanKpis = securityScanService.getScanKpis();

  const recentAlerts = threats.slice(0, 5).map((t) => ({
    message: t.message || t.type,
    severity: t.severity,
    ip: t.ip,
    ago: t.timestamp
  }));

  return {
    security_score: Math.max(0, Math.min(100, securityScore)),
    system_status: systemStatus,
    state,
    threat_score: threatScore,
    threat_level: threatLevel,
    active_threats: threats.filter((t) => t.severity !== "LOW").length,
    threats_low: threats.filter((t) => t.severity === "LOW").length,
    blocked_ips: blocked.length,
    active_sessions: sessions.active_count,
    suspicious_sessions: sessions.suspicious_count,
    compliance_score: compliance.score,
    backup_age_hours: backupAge,
    backup_ok: backupAge !== null && backupAge < 24,
    integrity,
    audit_stats: auditStats,
    recent_alerts: recentAlerts,
    threats: threats.slice(0, 20),
    pentest: scanKpis,
    vulnerability_report: {
      last_scan_at: scanKpis.last_scan_at,
      open_findings: scanKpis.open_findings,
      critical_findings: scanKpis.critical_findings,
      status: scanKpis.pentest_status
    }
  };
}

async function getThreatEngineData() {
  const threats = await orchestrator.buildThreatFeedFromDb();
  const { score, level } = orchestrator.computeThreatScore(threats);
  const blocked = await orchestrator.listBlockedIps();
  return {
    live: true,
    threat_score: score,
    threat_level: level,
    threats,
    blocked_ips: blocked,
    auto_response: true,
    auto_lockdown: true
  };
}

async function getIntrusionShieldData() {
  const events = [];
  try {
    const rows = await threatMonitorService.listThreats({ status: "OPEN", limit: 20 });
    rows.forEach((r) => {
      events.push({
        id: r.incident_code,
        type: r.incident_type,
        action: r.severity === "CRITICAL" || r.severity === "HIGH" ? "Blocked" : "Flagged",
        message: r.title,
        timestamp: r.detected_at || r.created_at
      });
    });
  } catch (_) {
    /* optional */
  }
  const blocked = await orchestrator.listBlockedIps();
  const sessions = await sessionService.listActiveSessions({ limit: 100 });
  return {
    rules: INTRUSION_RULES,
    active_rules: INTRUSION_RULES.filter((r) => r.enabled).length,
    events,
    blocked_ips_count: blocked.length,
    flagged_sessions: sessions.filter((s) => s.flagged).length
  };
}

const LOCKDOWN_LEVELS = {
  1: { label: "RESTRICT", patch: { read_only_mode: true }, description: "Disable new logins, read-only mode" },
  2: { label: "SUSPEND", patch: { read_only_mode: true, lock_system: true }, description: "All sessions terminated, login disabled" },
  3: { label: "FREEZE", patch: { read_only_mode: true, lock_system: true, freeze_database: true, disable_apis: true }, description: "Database writes frozen, API endpoints closed" },
  4: { label: "SHUTDOWN", patch: { read_only_mode: true, lock_system: true, freeze_database: true, disable_apis: true, disable_exports: true, recovery_mode: true }, description: "Full system offline, maintenance mode" }
};

async function executeLockdown(level, req, note = "") {
  const lvl = Number(level);
  const def = LOCKDOWN_LEVELS[lvl];
  if (!def) return { ok: false, error: "Invalid lockdown level." };
  const next = systemSecurityStateService.updateSecurityState({ ...def.patch, note: note || `Level ${lvl} ${def.label}` }, req.user);
  if (lvl >= 2) {
    await sessionService.killAllSessionsExcept(null, req.user?.id);
  }
  await orchestrator.handleEvent(
    {
      type: "LOCKDOWN",
      severity: lvl >= 3 ? "CRITICAL" : "HIGH",
      message: `Lockdown Level ${lvl} — ${def.label}`,
      resource: "system/lockdown",
      result: "SUCCESS"
    },
    req
  );
  return { ok: true, level: lvl, label: def.label, state: next };
}

async function restoreLockdown(req, note = "") {
  systemSecurityStateService.resetSecurityState(req.user);
  await orchestrator.handleEvent(
    {
      type: "LOCKDOWN_RESTORE",
      severity: "MEDIUM",
      message: "System restored to operational state",
      resource: "system/lockdown",
      result: "SUCCESS"
    },
    req
  );
  return { ok: true, state: systemSecurityStateService.getSecurityState(), note };
}

async function getLockdownStatus() {
  const state = systemSecurityStateService.getSecurityState();
  let lastEvent = null;
  try {
    const rows = await auditLedger.listAuditEntries({ limit: 1, action: "LOCKDOWN" });
    lastEvent = rows[0] || null;
  } catch (_) {
    /* optional */
  }
  return {
    operational: !state.lock_system && !state.freeze_database,
    state,
    levels: LOCKDOWN_LEVELS,
    auto_lockdown: { critical_threat: true, high_threat_burst: true, admin_compromise: true },
    last_event: lastEvent
  };
}

async function getBackupVaultData() {
  const status = getBackupStatus();
  const history = (status.recent_history || []).map((h, i) => ({
    id: `snap-${i}`,
    name: h.started_at ? `auto-${h.started_at.slice(0, 10)}` : `backup-${i}`,
    date: h.completed_at || h.started_at,
    size: h.results?.reduce((s, r) => s + (r.bytes || 0), 0) || 0,
    status: h.ok ? "Good" : h.partial ? "Partial" : "Failed"
  }));
  const lastAt = status.last_backup?.completed_at;
  const ageH = lastAt ? Math.round((Date.now() - Date.parse(lastAt)) / 3600000) : null;
  return {
    last_backup: lastAt,
    last_backup_age_hours: ageH,
    healthy: ageH !== null && ageH < 24,
    snapshots: history,
    storage_used_gb: null,
    storage_limit_gb: 50,
    auto_backup_hours: status.interval_hours || 6,
    retention_days: status.retain_days || 30,
    status
  };
}

async function runBackupNow(req) {
  const result = await runFullBackup();
  await orchestrator.handleEvent(
    { type: "BACKUP", severity: "LOW", message: "Manual backup triggered", resource: "system/backup", result: result.ok ? "SUCCESS" : "FAILED" },
    req
  );
  return { result, vault: await getBackupVaultData() };
}

module.exports = {
  INTRUSION_RULES,
  LOCKDOWN_LEVELS,
  getDashboardSummary,
  getThreatEngineData,
  getIntrusionShieldData,
  executeLockdown,
  restoreLockdown,
  getLockdownStatus,
  getBackupVaultData,
  runBackupNow
};
