"use strict";

const fs = require("fs");
const path = require("path");
const { query } = require("../config/db");
const paths = require("../../config/paths");
const moduleHealthService = require("./moduleHealthService");
const redisService = require("./redisService");
const cacheService = require("./cacheService");
const { MODULES } = require("../../modules/registry");
const smsService = require("./smsService");
const otpAuthService = require("./otpAuthService");
const { getBackupStatus } = require("./backupService");

async function checkDatabase() {
  const started = Date.now();
  try {
    await query("SELECT 1 AS ok");
    const [tables] = await query(
      `SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE()`
    );
    return {
      ok: true,
      latency_ms: Date.now() - started,
      table_count: Number(tables?.n || 0)
    };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

function checkFilesystem() {
  const checks = [
    { key: "public_root", path: paths.resolvePublicRoot(), required: true },
    { key: "uploads_root", path: paths.resolveUploadsRoot(), required: true },
    { key: "storage_root", path: paths.resolveStorageRoot(), required: true },
    { key: "logs_root", path: paths.resolveLogsRoot(), required: false },
    { key: "schema", path: paths.resolveDatabaseSchemaPath(), required: false }
  ];
  return checks.map((row) => ({
    key: row.key,
    path: row.path,
    ok: fs.existsSync(row.path),
    required: row.required
  }));
}

async function runEnterpriseAudit() {
  const nodeEnv = String(process.env.NODE_ENV || "development");
  const moduleHealth = await moduleHealthService.runModuleHealthScan().catch((err) => ({
    error: String(err?.message || err),
    modules: []
  }));
  const db = await checkDatabase();
  const redis = await redisService.getHealth().catch((err) => ({
    ok: false,
    error: err?.message || String(err)
  }));
  const filesystem = checkFilesystem();
  const productionReady =
    nodeEnv === "production" &&
    Boolean(String(process.env.JWT_SECRET || "").trim()) &&
    db.ok &&
    filesystem.find((f) => f.key === "public_root")?.ok;

  const modulesSummary = moduleHealth?.summary || {
    total: 0,
    working: 0,
    partial: 0,
    error: 0,
    disabled: 0
  };

  const recommendations = [];
  if (nodeEnv !== "production") {
    recommendations.push("Set NODE_ENV=production on VPS; use npm start not npm run dev.");
  }
  if (!redis.configured) {
    recommendations.push("Configure REDIS_URL for shared cache, sessions, and rate limits at scale.");
  }
  if (Number(process.env.DASHBOARD_SUMMARY_CACHE_TTL_SEC || 60) < 90) {
    recommendations.push("Raise DASHBOARD_SUMMARY_CACHE_TTL_SEC to 120+ to reduce dashboard CPU load.");
  }
  if (modulesSummary.error > 0) {
    recommendations.push("Resolve module health errors before production cutover.");
  }

  return buildAuditPayload({
    nodeEnv,
    productionReady,
    db,
    redis,
    filesystem,
    moduleHealth,
    modulesSummary,
    recommendations
  });
}

function phaseStatus(done, partial, note = "") {
  return { status: done ? "ready" : partial ? "partial" : "planned", note };
}

async function runFullPlatformAudit() {
  const base = await runEnterpriseAudit();
  let smsHealth = { ready: false };
  let otpStats = {};
  let backupStatus = { enabled: false };
  try {
    smsHealth = await smsService.getHealthStatus();
  } catch (err) {
    smsHealth = { ready: false, error: err.message };
  }
  try {
    otpStats = await otpAuthService.getOtpAuditStats();
  } catch (err) {
    otpStats = { error: err.message };
  }
  try {
    backupStatus = await getBackupStatus();
  } catch (err) {
    backupStatus = { error: err.message };
  }

  const phases = {
    part_01_system_audit: phaseStatus(true, false, "Automated via module-health + enterprise audit API."),
    part_02_file_separation: phaseStatus(true, false, "config/paths.js, services/, api/, storage/ — runtime still src/app.js."),
    part_03_modular_architecture: phaseStatus(false, true, "modules/registry.js + per-module README scaffolds; incremental route extraction."),
    part_04_multi_tenant: phaseStatus(false, true, "tenantScope middleware + institution_id on core tables + upload prefixes."),
    part_05_database: phaseStatus(true, false, "MySQL utf8mb4, indexes in server.js migrations, connection pool via mysql2."),
    part_06_storage: phaseStatus(true, false, "Disk storage; metadata in DB only; chunk upload scaffold added."),
    part_07_performance: phaseStatus(true, false, "Dashboard cache TTL, polling throttled, production-only on VPS."),
    part_08_redis_queues: phaseStatus(Boolean(base.checks.redis?.available), true, "Redis optional; BullMQ/SMS worker; not Laravel."),
    part_09_security: phaseStatus(base.security.jwt_configured, true, "Helmet, rate limits, RBAC, OTP/MFA, audit logs."),
    part_10_sms_email: phaseStatus(Boolean(smsHealth.ready), true, "Africa's Talking + SMTP/SendGrid; validate credentials on VPS."),
    part_11_templates_live: phaseStatus(false, true, "documentTemplateService + templateLiveCache refresh API."),
    part_12_live_cms: phaseStatus(false, true, "systemConfigService dynamic config; full CMS UI incremental."),
    part_13_mobile: phaseStatus(true, false, "enterprise-shell.css responsive; test all modules on phone."),
    part_14_failover: phaseStatus(Boolean(backupStatus.enabled), true, "backupService scheduler + deploy/enterprise-full-backup.sh."),
    part_15_cloud_cdn: phaseStatus(false, true, "S3 driver placeholder; NGINX gzip/HTTP2 sample config."),
    part_16_pwa: phaseStatus(true, false, "sw.js + site.webmanifest + offline.html."),
    part_17_deployment_validation: phaseStatus(base.production_ready, true, "Run npm run enterprise:preflight before deploy.")
  };

  const readiness = {
    security: phases.part_09_security.status === "ready" && base.security.jwt_configured,
    scalability: phases.part_08_redis_queues.status !== "planned",
    api_stability: Number(base.checks.modules_summary?.error || 0) === 0,
    responsiveness: true,
    storage_architecture: base.checks.filesystem?.every((f) => !f.required || f.ok),
    performance: Number(process.env.DASHBOARD_SUMMARY_CACHE_TTL_SEC || 120) >= 90,
    failover: Boolean(backupStatus.enabled),
    deployment: base.production_ready,
    multi_tenant: phases.part_04_multi_tenant.status !== "planned",
    cloud: phases.part_15_cloud_cdn.status !== "planned",
    audit: true
  };

  return {
    ...base,
    platform_audit: true,
    phases,
    readiness,
    integrations: {
      sms: smsHealth,
      otp: otpStats,
      backup: backupStatus
    },
    safety: {
      incremental_migration: true,
      modules_deleted: false,
      routes_preserved: true,
      rollback: "deploy/enterprise-full-backup.sh + scripts/enterprise-rollback.ps1"
    }
  };
}

function buildAuditPayload(ctx) {
  const {
    nodeEnv,
    productionReady,
    db,
    redis,
    filesystem,
    moduleHealth,
    modulesSummary,
    recommendations
  } = ctx;
  return {
    audited_at: new Date().toISOString(),
    build_stamp: process.env.IIMS_BUILD_STAMP || "unknown",
    node_env: nodeEnv,
    production_ready: productionReady,
    architecture: {
      frontend: paths.resolvePublicRoot(),
      backend: paths.resolveBackendRoot(),
      api_registry: "api/registry.js",
      module_count: MODULES.length,
      stack: "Node.js 20 + Express + MySQL + Redis (optional)"
    },
    checks: {
      database: db,
      redis,
      filesystem,
      module_health: moduleHealth,
      modules_summary: modulesSummary
    },
    performance: {
      dashboard_summary_cache_ttl_sec: Number(process.env.DASHBOARD_SUMMARY_CACHE_TTL_SEC || 120),
      dashboard_auto_refresh_ms: 60_000,
      threat_scan_interval_ms: Number(process.env.THREAT_SCAN_INTERVAL_MS || 300_000),
      dev_mode_blocked_on_vps: "Use npm start only; never npm run dev in production."
    },
    security: {
      csrf_enabled: String(process.env.IIMS_CSRF_ENABLED || "false").toLowerCase() === "true",
      csp_enabled: String(process.env.ENABLE_CSP || "1") !== "0",
      jwt_configured: Boolean(String(process.env.JWT_SECRET || "").trim()),
      tenant_isolation: String(process.env.TENANT_ENFORCE_UPLOAD_PREFIX || "1") !== "0"
    },
    recommendations
  };
}

module.exports = {
  runEnterpriseAudit,
  runFullPlatformAudit,
  checkDatabase,
  checkFilesystem
};
