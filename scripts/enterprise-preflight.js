#!/usr/bin/env node
"use strict";

/**
 * Pre-change / pre-deploy validation — does not modify data.
 */
require("dotenv").config({ path: ".env.local" });
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { runFullPlatformAudit } = require("../src/services/enterpriseAuditService");
const paths = require("../config/paths");

async function main() {
  console.log("[enterprise-preflight] THE-IMIS safety checks\n");
  paths.ensureEnterpriseLayout();

  const backupDir = paths.resolveBackupsRoot();
  if (!fs.existsSync(backupDir)) {
    console.warn("[warn] backups/ missing — run scripts/enterprise-safety-backup.ps1 first.");
  } else {
    console.log("[ok] backups directory:", backupDir);
  }

  if (String(process.env.NODE_ENV || "") === "development") {
    console.warn("[warn] NODE_ENV=development — production VPS must use NODE_ENV=production");
  }

  if (String(process.argv[2] || "").includes("dev")) {
    console.error("[fail] Never deploy with npm run dev / nodemon on production.");
    process.exitCode = 1;
  }

  const publicRoot = paths.resolvePublicRoot();
  const indexOk = fs.existsSync(path.join(publicRoot, "index.html"));
  if (!indexOk) {
    console.error("[fail] public/index.html missing — homepage will show Not found.");
    process.exitCode = 1;
  } else {
    console.log("[ok] Public UI root:", publicRoot);
  }

  const { isMysqldumpAvailable, resolveMysqldumpBinary } = require("../src/services/backupService");
  const mysqldumpOk = isMysqldumpAvailable();
  console.log(mysqldumpOk ? "[ok] mysqldump:" : "[warn] mysqldump not found (Windows dev — OK for app test; required on VPS)", mysqldumpOk ? resolveMysqldumpBinary() : "set MYSQLDUMP_PATH");

  const audit = await runFullPlatformAudit();
  const port = Number(process.env.PORT || 5002);
  const deployReadyLocal =
    audit.checks?.database?.ok &&
    indexOk &&
    Number(audit.checks?.modules_summary?.error || 0) === 0;
  const deployReadyVpsNote =
    "On VPS also need: NODE_ENV=production, JWT_SECRET, REDIS_URL, mysqldump, SSL, PM2.";

  console.log(JSON.stringify({
    app_url: `http://localhost:${port}/`,
    production_ready_flag: audit.production_ready,
    deploy_ready_for_local_testing: deployReadyLocal,
    modules_error: audit.checks?.modules_summary?.error,
    redis: audit.checks?.redis?.available,
    mysqldump_available: mysqldumpOk,
    phases_partial: Object.values(audit.phases || {}).filter((p) => p.status === "partial").length,
    note: deployReadyVpsNote
  }, null, 2));

  if (!audit.checks?.database?.ok) {
    console.error("[fail] Database unreachable.");
    process.exitCode = 1;
  }
  if (Number(audit.checks?.modules_summary?.error || 0) > 0) {
    console.warn("[warn] Module health reports errors — review GET /api/system/module-health");
  }
  console.log("\n[enterprise-preflight] Complete. Full report: npm run enterprise:reports");
}

main().catch((err) => {
  console.error("[enterprise-preflight]", err.message);
  process.exitCode = 1;
});
