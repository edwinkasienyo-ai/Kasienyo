"use strict";

const { query } = require("../config/db");
const cacheService = require("./cacheService");
const redisService = require("./redisService");
const { runModuleHealthScan } = require("./moduleHealthService");
const errorIntelligenceService = require("./errorIntelligenceService");
const { getDemoSelfHealingDashboard } = require("./securityDemoDataService");
const { sendOpsAlert } = require("./opsAlertService");
const { execFile } = require("child_process");
const { promisify } = require("util");
const execFileAsync = promisify(execFile);

const DEFAULT_SCAN_MS = String(process.env.NODE_ENV || "").toLowerCase() === "production" ? 300_000 : 30_000;
const SCAN_INTERVAL_MS = Math.max(Number(process.env.SELF_HEALING_SCAN_MS || DEFAULT_SCAN_MS), 60_000);
const SAFE_REPAIR_ACTIONS = new Set([
  "cache_rebuild",
  "permission_sync",
  "queue_recovery",
  "connection_retry",
  "pm2_restart",
  "merit_resync"
]);

let schedulerHandle = null;
let lastScan = null;
let lastAutoRepair = null;
const repairHistory = [];
const recoveryActionsLog = [];
const detectedErrors = [];

function pushRepair(entry) {
  repairHistory.unshift({ ...entry, at: new Date().toISOString() });
  if (repairHistory.length > 300) repairHistory.length = 300;
}

function pushRecovery(entry) {
  recoveryActionsLog.unshift({ ...entry, at: new Date().toISOString() });
  if (recoveryActionsLog.length > 300) recoveryActionsLog.length = 300;
}

function pushDetectedError(entry) {
  detectedErrors.unshift({ ...entry, at: new Date().toISOString() });
  if (detectedErrors.length > 200) detectedErrors.length = 200;
}

async function probeDatabaseHealth() {
  const started = Date.now();
  try {
    await query("SELECT 1 AS ok");
    return {
      status: "healthy",
      latency_ms: Date.now() - started,
      message: "Database connection OK."
    };
  } catch (err) {
    pushDetectedError({
      source: "database",
      severity: "high",
      message: String(err?.message || "db_unreachable")
    });
    return {
      status: "error",
      latency_ms: Date.now() - started,
      message: String(err?.message || "Database unreachable.")
    };
  }
}

async function probeApiHealth() {
  const checks = [
    { path: "/api/health", ok: true, note: "Health endpoint registered." },
    {
      path: "redis",
      ok: redisService.isAvailable(),
      note: redisService.isAvailable() ? "Redis connected." : "Redis unavailable — memory fallback."
    },
    {
      path: "cache",
      ok: true,
      note: `Cache entries: ${cacheService.stats().memory_entries}`
    }
  ];
  const failed = checks.filter((c) => c.ok === false);
  return {
    status: failed.length ? "degraded" : "healthy",
    checks,
    failed_count: failed.length
  };
}

async function probeModuleHealth() {
  const scan = await runModuleHealthScan();
  const modules = Array.isArray(scan?.modules) ? scan.modules : [];
  const errors = modules.filter((m) => m.status === "error");
  errors.forEach((mod) => {
    pushDetectedError({
      source: "module",
      severity: "medium",
      module_key: mod.key,
      message: mod.api?.note || mod.ui?.note || "Module health error"
    });
  });
  return {
    status: errors.length ? "degraded" : "healthy",
    summary: scan.summary || {},
    modules: modules.slice(0, 40),
    error_modules: errors.slice(0, 20)
  };
}

async function runHealthScan() {
  const [api, database, modules] = await Promise.all([
    probeApiHealth(),
    probeDatabaseHealth(),
    probeModuleHealth()
  ]);
  lastScan = {
    scanned_at: new Date().toISOString(),
    api,
    database,
    modules,
    open_errors: detectedErrors.slice(0, 30)
  };
  return lastScan;
}

async function executeSafeRepair(actionId, actor = null) {
  const action = String(actionId || "").trim();
  if (!SAFE_REPAIR_ACTIONS.has(action)) {
    return { error: "Unsupported or unsafe repair action.", action };
  }

  const result = { action, actor: actor?.role || null, steps: [] };

  if (action === "cache_rebuild") {
    await cacheService.delPrefix("dashboard");
    await cacheService.delPrefix("module");
    result.steps.push("Cleared dashboard and module cache namespaces.");
  } else if (action === "permission_sync") {
    await cacheService.delPrefix("permissions");
    await cacheService.delPrefix("module-rights");
    result.steps.push("Cleared permission cache namespaces.");
  } else if (action === "queue_recovery") {
    result.steps.push("SMS/AI queue recovery stub — no destructive purge performed.");
    result.queue_note = "Review /api/ai/queue/stats and sms dispatch logs.";
  } else if (action === "connection_retry") {
    try {
      await query("SELECT 1");
      result.steps.push("Database connection retry succeeded.");
    } catch (err) {
      result.steps.push(`Database retry failed: ${err.message}`);
      result.error = err.message;
    }
    if (redisService.isAvailable()) {
      result.steps.push("Redis connection available.");
    } else {
      result.steps.push("Redis still unavailable — using in-memory fallback.");
    }
  } else if (action === "pm2_restart") {
    const target = String(process.env.IMIS_PROCESS_RESTART_CMD || "docker restart imis_app").trim();
    try {
      await execFileAsync(target.split(" ")[0], target.split(" ").slice(1), {
        timeout: 120000,
        windowsHide: true
      });
      result.steps.push(`Process restart issued: ${target}`);
    } catch (err) {
      result.steps.push(`Restart failed: ${err.message}`);
      result.error = err.message;
    }
  } else if (action === "merit_resync") {
    await cacheService.delPrefix("merit");
    await cacheService.delPrefix("exam");
    result.steps.push("Cleared merit and exam cache namespaces for resync.");
  }

  const entry = {
    action,
    actor_user_id: actor?.id || null,
    actor_role: actor?.role || null,
    success: !result.error,
    detail: result
  };
  pushRepair(entry);
  pushRecovery(entry);
  lastAutoRepair = entry;
  if (!result.error) {
    sendOpsAlert(
      "SELF_HEALING",
      `Safe repair completed: ${action}`,
      { detail: result.steps.join("; "), userId: actor?.id || null }
    ).catch(() => {});
  } else {
    sendOpsAlert(
      "SELF_HEALING_FAILED",
      `Repair failed: ${action}`,
      { detail: result.error, userId: actor?.id || null }
    ).catch(() => {});
  }
  return result;
}

function getSelfHealingRules() {
  return [
    {
      id: "db_unreachable",
      trigger: "database.status=error",
      action: "connection_retry",
      auto: true,
      safe: true
    },
    {
      id: "module_error",
      trigger: "module.status=error",
      action: "cache_rebuild",
      auto: false,
      safe: true
    },
    {
      id: "permission_drift",
      trigger: "403 module access spike",
      action: "permission_sync",
      auto: false,
      safe: true
    },
    {
      id: "queue_backlog",
      trigger: "sms queue depth high",
      action: "queue_recovery",
      auto: false,
      safe: true
    },
    {
      id: "app_unresponsive",
      trigger: "api health degraded",
      action: "pm2_restart",
      auto: false,
      safe: true
    },
    {
      id: "merit_drift",
      trigger: "merit cache stale",
      action: "merit_resync",
      auto: false,
      safe: true
    }
  ];
}

async function runAutoRepairCycle(actor = null) {
  if (!lastScan) await runHealthScan();
  const actions = [];
  if (lastScan?.database?.status === "error") {
    // eslint-disable-next-line no-await-in-loop
    actions.push(await executeSafeRepair("connection_retry", actor));
  }
  return { actions, note: "Only safe auto-repairs executed — no schema or bulk data changes." };
}

function getDashboardPayload() {
  const base = {
    last_scan: lastScan,
    last_auto_repair: lastAutoRepair,
    detected_errors: detectedErrors.slice(0, 40),
    repair_history: repairHistory.slice(0, 50),
    recovery_log: recoveryActionsLog.slice(0, 50),
    rules: getSelfHealingRules(),
    scan_interval_ms: SCAN_INTERVAL_MS,
    demo_mode: false
  };
  if (lastScan || repairHistory.length || recoveryActionsLog.length) {
    return base;
  }
  const demo = getDemoSelfHealingDashboard();
  return {
    ...demo,
    ...base,
    last_scan: demo.last_scan,
    detected_errors: demo.detected_errors,
    repair_history: demo.repair_history,
    recovery_log: demo.recovery_log,
    rules: demo.rules,
    demo_mode: true
  };
}

function startSelfHealingScheduler() {
  if (schedulerHandle) return schedulerHandle;
  let scanInFlight = false;
  const tick = async () => {
    if (scanInFlight) return;
    scanInFlight = true;
    try {
      await runHealthScan();
      await runAutoRepairCycle();
    } catch (err) {
      pushDetectedError({
        source: "scheduler",
        severity: "medium",
        message: String(err?.message || "scan_failed")
      });
    } finally {
      scanInFlight = false;
    }
  };
  tick().catch(() => {});
  schedulerHandle = setInterval(() => {
    tick().catch(() => {});
  }, SCAN_INTERVAL_MS);
  if (typeof schedulerHandle.unref === "function") schedulerHandle.unref();
  return schedulerHandle;
}

function stopSelfHealingScheduler() {
  if (schedulerHandle) {
    clearInterval(schedulerHandle);
    schedulerHandle = null;
  }
}

module.exports = {
  startSelfHealingScheduler,
  stopSelfHealingScheduler,
  runHealthScan,
  runAutoRepairCycle,
  executeSafeRepair,
  getDashboardPayload,
  getRepairHistory: () => repairHistory.slice(),
  getRecoveryLog: () => recoveryActionsLog.slice(),
  getSelfHealingRules,
  analyzeError: errorIntelligenceService.analyzePastedError,
  simulateActions: errorIntelligenceService.simulateSafeActions,
  generateReport: errorIntelligenceService.generateAnalysisReport
};
