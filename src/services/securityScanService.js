"use strict";

const fs = require("fs");
const path = require("path");
const { getBackupStatus } = require("./backupService");
const systemSecurityStateService = require("./systemSecurityStateService");

const SCAN_PATH = path.join(process.cwd(), "data", "security-scans.json");
const DEFAULT_SCAN_MS =
  String(process.env.NODE_ENV || "").toLowerCase() === "production"
    ? 24 * 60 * 60 * 1000
    : 6 * 60 * 60 * 1000;
const SCAN_INTERVAL_MS = Math.max(Number(process.env.SECURITY_SCAN_INTERVAL_MS || DEFAULT_SCAN_MS), 300_000);

let schedulerHandle = null;
let lastScan = null;

function parseTruthy(value, fallback = false) {
  if (value == null || value === "") return fallback;
  const normalized = String(value).trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

function readScanFile() {
  try {
    if (!fs.existsSync(SCAN_PATH)) return { history: [] };
    return JSON.parse(fs.readFileSync(SCAN_PATH, "utf8"));
  } catch (_) {
    return { history: [] };
  }
}

function writeScanFile(payload) {
  const dir = path.dirname(SCAN_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(SCAN_PATH, JSON.stringify(payload, null, 2));
}

function addFinding(findings, { id, severity, title, detail, remediation, status = "OPEN" }) {
  findings.push({ id, severity, title, detail, remediation, status });
}

async function runSecurityScan(appRef = null) {
  const findings = [];
  const startedAt = new Date().toISOString();

  const csrfEnabled = parseTruthy(process.env.IIMS_CSRF_ENABLED, false);
  if (!csrfEnabled) {
    addFinding(findings, {
      id: "CSRF_DISABLED",
      severity: "HIGH",
      title: "CSRF protection disabled",
      detail: "IIMS_CSRF_ENABLED is not true in production.",
      remediation: "Set IIMS_CSRF_ENABLED=true in .env and restart the application container."
    });
  } else {
    addFinding(findings, {
      id: "CSRF_ENABLED",
      severity: "INFO",
      title: "CSRF protection enabled",
      detail: "IIMS_CSRF_ENABLED=true",
      remediation: "No action required.",
      status: "PASS"
    });
  }

  const jwtSecret = String(process.env.JWT_SECRET || process.env.SESSION_SECRET || "").trim();
  if (!jwtSecret || jwtSecret.length < 32) {
    addFinding(findings, {
      id: "JWT_SECRET_WEAK",
      severity: "CRITICAL",
      title: "JWT secret missing or too short",
      detail: "JWT_SECRET should be at least 32 characters.",
      remediation: "Set a strong JWT_SECRET in .env."
    });
  } else {
    addFinding(findings, {
      id: "JWT_SECRET_OK",
      severity: "INFO",
      title: "JWT secret configured",
      detail: "JWT secret length acceptable.",
      remediation: "No action required.",
      status: "PASS"
    });
  }

  const backupEnc = parseTruthy(process.env.BACKUP_ENCRYPTION_ENABLED, false);
  if (!backupEnc) {
    addFinding(findings, {
      id: "BACKUP_UNENCRYPTED",
      severity: "HIGH",
      title: "Backup encryption not enabled",
      detail: "BACKUP_ENCRYPTION_ENABLED is false.",
      remediation: "Set BACKUP_ENCRYPTION_ENABLED=true and BACKUP_ENCRYPTION_KEY (32+ chars)."
    });
  } else {
    addFinding(findings, {
      id: "BACKUP_ENCRYPTION_ON",
      severity: "INFO",
      title: "Backup encryption enabled",
      detail: "Encrypted backups configured.",
      remediation: "No action required.",
      status: "PASS"
    });
  }

  const backup = getBackupStatus();
  const lastAt = backup.last_backup?.completed_at;
  const ageH = lastAt ? Math.round((Date.now() - Date.parse(lastAt)) / 3600000) : null;
  if (ageH === null || ageH > 24) {
    addFinding(findings, {
      id: "BACKUP_STALE",
      severity: "HIGH",
      title: "Recent backup missing or stale",
      detail: ageH == null ? "No backup recorded." : `Last backup ${ageH}h ago.`,
      remediation: "Run backup scheduler or scripts/backup-restore-acceptance.js on VPS."
    });
  } else {
    addFinding(findings, {
      id: "BACKUP_FRESH",
      severity: "INFO",
      title: "Backup within 24h",
      detail: `Last backup ${ageH}h ago.`,
      remediation: "No action required.",
      status: "PASS"
    });
  }

  const gateActive = Boolean(appRef?.get?.("securityStateGateActive"));
  if (!gateActive) {
    addFinding(findings, {
      id: "LOCKDOWN_GATE_MISSING",
      severity: "CRITICAL",
      title: "Emergency lockdown gate not mounted",
      detail: "securityStateGateActive flag is false.",
      remediation: "Ensure registerSecurityStateGate(app) runs at startup."
    });
  } else {
    addFinding(findings, {
      id: "LOCKDOWN_GATE_OK",
      severity: "INFO",
      title: "Emergency lockdown gate active",
      detail: "evaluateApiRequest enforced on /api routes.",
      remediation: "No action required.",
      status: "PASS"
    });
  }

  const state = systemSecurityStateService.getSecurityState();
  if (state.lock_system || state.freeze_database) {
    addFinding(findings, {
      id: "SYSTEM_LOCKED",
      severity: "MEDIUM",
      title: "System lockdown state active",
      detail: JSON.stringify({
        lock_system: state.lock_system,
        freeze_database: state.freeze_database,
        read_only_mode: state.read_only_mode
      }),
      remediation: "Restore via Security → Emergency Controls when incident is resolved."
    });
  }

  const telegramOk =
    String(process.env.TELEGRAM_BOT_TOKEN || "").trim() &&
    String(process.env.TELEGRAM_CHAT_ID || "").trim();
  if (!telegramOk) {
    addFinding(findings, {
      id: "TELEGRAM_ALERTS_OFF",
      severity: "MEDIUM",
      title: "Telegram security alerts not configured",
      detail: "TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID missing.",
      remediation: "Configure Telegram bot credentials for self-healing and incident alerts."
    });
  } else {
    addFinding(findings, {
      id: "TELEGRAM_ALERTS_ON",
      severity: "INFO",
      title: "Telegram alerts configured",
      detail: "Ops alert channel available.",
      remediation: "No action required.",
      status: "PASS"
    });
  }

  addFinding(findings, {
    id: "DB_REPLICATION_MANUAL",
    severity: "INFO",
    title: "DB replication / PITR (infrastructure)",
    detail: "Off-site replication and point-in-time recovery require VPS/MySQL infrastructure outside app code.",
    remediation: "Configure MySQL binlog + replica or managed DB PITR on Hostinger VPS.",
    status: "DOCUMENTED"
  });

  const openCount = findings.filter((f) => f.status === "OPEN").length;
  const criticalCount = findings.filter((f) => f.severity === "CRITICAL" && f.status === "OPEN").length;
  const highCount = findings.filter((f) => f.severity === "HIGH" && f.status === "OPEN").length;

  const scan = {
    scanned_at: startedAt,
    completed_at: new Date().toISOString(),
    findings,
    summary: {
      total: findings.length,
      open: openCount,
      critical: criticalCount,
      high: highCount,
      passed: findings.filter((f) => f.status === "PASS").length
    },
    pentest_cadence: {
      last_scan: startedAt,
      next_recommended: new Date(Date.now() + SCAN_INTERVAL_MS).toISOString(),
      interval_hours: Math.round(SCAN_INTERVAL_MS / 3600000)
    }
  };

  lastScan = scan;
  const file = readScanFile();
  file.last_scan = scan;
  file.history = [scan, ...(file.history || [])].slice(0, 60);
  writeScanFile(file);
  return scan;
}

function getLastScan() {
  if (lastScan) return lastScan;
  const file = readScanFile();
  return file.last_scan || null;
}

function getScanKpis() {
  const scan = getLastScan();
  if (!scan) {
    return {
      last_scan_at: null,
      open_findings: null,
      critical_findings: null,
      pentest_status: "NOT_RUN"
    };
  }
  return {
    last_scan_at: scan.scanned_at,
    open_findings: scan.summary?.open ?? 0,
    critical_findings: scan.summary?.critical ?? 0,
    high_findings: scan.summary?.high ?? 0,
    passed_checks: scan.summary?.passed ?? 0,
    pentest_status: (scan.summary?.critical ?? 0) > 0 ? "CRITICAL" : (scan.summary?.open ?? 0) > 0 ? "ATTENTION" : "HEALTHY",
    next_scan_recommended: scan.pentest_cadence?.next_recommended || null
  };
}

function startSecurityScanScheduler(appRef = null) {
  if (schedulerHandle) return schedulerHandle;
  const tick = () => {
    runSecurityScan(appRef).catch((err) => {
      // eslint-disable-next-line no-console
      console.warn("[security-scan] scheduled scan failed:", err?.message || err);
    });
  };
  tick();
  schedulerHandle = setInterval(tick, SCAN_INTERVAL_MS);
  if (typeof schedulerHandle.unref === "function") schedulerHandle.unref();
  return schedulerHandle;
}

function stopSecurityScanScheduler() {
  if (schedulerHandle) {
    clearInterval(schedulerHandle);
    schedulerHandle = null;
  }
}

module.exports = {
  runSecurityScan,
  getLastScan,
  getScanKpis,
  startSecurityScanScheduler,
  stopSecurityScanScheduler,
  SCAN_PATH
};
