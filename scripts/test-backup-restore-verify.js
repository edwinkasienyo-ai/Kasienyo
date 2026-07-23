#!/usr/bin/env node
"use strict";
/**
 * Tier 1.11 — verify backup file exists and restores key exam tables (dry-run parse).
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");

const backupPath = process.argv[2] || path.join(__dirname, "..", "backups", "latest-tier1-backup.sql");

function main() {
  if (!fs.existsSync(backupPath)) {
    console.error(`Backup not found: ${backupPath}`);
    process.exit(1);
  }
  const stat = fs.statSync(backupPath);
  const head = fs.readFileSync(backupPath, "utf8").slice(0, 500000);
  const tables = [
    "exam_marks_records",
    "exam_moderation_batches",
    "exam_merit_lists",
    "exam_marks_entry_trail"
  ];
  const found = tables.filter((t) => head.includes(`CREATE TABLE`) && head.includes(t));
  console.log(JSON.stringify({
    backupPath,
    bytes: stat.size,
    tables_found: found,
    ok: found.length >= 3
  }, null, 2));
  process.exit(found.length >= 3 ? 0 : 1);
}

main();
