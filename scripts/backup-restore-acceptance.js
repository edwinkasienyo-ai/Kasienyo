#!/usr/bin/env node
"use strict";

/**
 * Backup restore acceptance — verifies latest backup headers without full restore.
 * Usage: node scripts/backup-restore-acceptance.js
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });

const fs = require("fs");
const path = require("path");
const { getBackupStatus, runFullBackup } = require("../src/services/backupService");

function readSqlHeader(filePath, maxBytes = 4096) {
  const fd = fs.openSync(filePath, "r");
  const buf = Buffer.alloc(maxBytes);
  const n = fs.readSync(fd, buf, 0, maxBytes, 0);
  fs.closeSync(fd);
  return buf.slice(0, n).toString("utf8");
}

async function main() {
  const status = getBackupStatus();
  let backup = status.last_backup;
  if (!backup?.results?.length) {
    // eslint-disable-next-line no-console
    console.log("[acceptance] No backup found — triggering runFullBackup...");
    backup = await runFullBackup();
  }

  const dbResult = (backup.results || []).find((r) => r.type === "database");
  if (!dbResult?.file || !fs.existsSync(dbResult.file)) {
    // eslint-disable-next-line no-console
    console.error("[acceptance] FAIL — database backup file missing");
    process.exit(1);
  }

  const file = dbResult.file;
  const isEncrypted = file.endsWith(".enc") || dbResult.encrypted;
  let headerOk = false;
  let headerSample = "";

  if (isEncrypted) {
    headerOk = fs.statSync(file).size > 32;
    headerSample = "encrypted-backup (aes-256-gcm)";
  } else {
    const header = readSqlHeader(file);
    headerSample = header.slice(0, 120).replace(/\s+/g, " ");
    headerOk =
      header.includes("MySQL dump") ||
      header.includes("CREATE TABLE") ||
      header.includes("MariaDB dump");
  }

  const report = {
    ok: headerOk && backup.ok !== false,
    backup_file: file,
    encrypted: Boolean(isEncrypted),
    bytes: dbResult.bytes,
    header_sample: headerSample,
    completed_at: backup.completed_at || backup.started_at,
    acceptance: headerOk ? "PASS" : "FAIL"
  };

  // eslint-disable-next-line no-console
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(2);
});
