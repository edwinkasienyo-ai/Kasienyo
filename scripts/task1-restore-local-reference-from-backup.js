#!/usr/bin/env node
"use strict";
/**
 * Restore rev589 LOCAL reference/catalog data from pre-import backup
 * WITHOUT touching production transactional tables (marks, learners, batches).
 *
 * Usage:
 *   node scripts/task1-restore-local-reference-from-backup.js --dry-run
 *   node scripts/task1-restore-local-reference-from-backup.js --apply
 */
require("dotenv").config();
const fs = require("fs");
const readline = require("readline");
const mysql = require("mysql2/promise");

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const BACKUP = args[0] || "backups/imis-db-2026-08-07T06-35-13-322Z.sql";
const APPLY = process.argv.includes("--apply");

/** Catalog / design tables — safe to restore from local backup. */
const REFERENCE_TABLES = [
  "exam_assessment_mappings",
  "acad_curric_master",
  "exam_module_registry",
  "exam_module_items",
  "public_resource_library",
  "public_resource_store_config",
  "institution_lesson_reminder_settings",
];

/** Never restore — production data must stay. */
const PROTECTED_TABLES = new Set([
  "exam_marks_records",
  "learners",
  "exam_batch_numbers",
  "exam_candidate_registrations",
  "users",
  "institutions",
  "exam_moderation_batches",
  "exam_merit_lists",
]);

async function extractTableSections(filePath, tables) {
  const want = new Set(tables.map((t) => t.toLowerCase()));
  const found = new Map();
  let current = null;
  let buf = [];

  const rl = readline.createInterface({ input: fs.createReadStream(filePath, { encoding: "utf8" }), crlfDelay: Infinity });

  for await (const line of rl) {
    const createMatch = line.match(/^CREATE TABLE `([^`]+)`/);
    if (createMatch) {
      if (current && buf.length) found.set(current, buf.join("\n"));
      current = createMatch[1].toLowerCase();
      buf = want.has(current) ? [line] : [];
      continue;
    }
    if (current && want.has(current)) {
      buf.push(line);
      if (/^UNLOCK TABLES;/.test(line)) {
        found.set(current, buf.join("\n"));
        current = null;
        buf = [];
      }
    }
  }
  if (current && buf.length) found.set(current, buf.join("\n"));
  return found;
}

async function main() {
  if (!fs.existsSync(BACKUP)) {
    console.error("Backup not found:", BACKUP);
    process.exit(1);
  }

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system",
    multipleStatements: true,
  });

  console.log("Extracting reference tables from", BACKUP);
  const sections = await extractTableSections(BACKUP, REFERENCE_TABLES);
  const report = { backup: BACKUP, tables: {}, apply: APPLY };

  for (const table of REFERENCE_TABLES) {
    if (PROTECTED_TABLES.has(table)) {
      report.tables[table] = { error: "protected — skipped" };
      continue;
    }
    const section = sections.get(table.toLowerCase());
    if (!section) {
      report.tables[table] = { status: "not_in_backup" };
      continue;
    }
    const insertLines = section.split("\n").filter((l) => l.startsWith("INSERT INTO"));
    const [before] = await conn.query(`SELECT COUNT(*) AS c FROM \`${table}\``).catch(() => [[{ c: null }]]);
    report.tables[table] = {
      status: "found",
      insert_statements: insertLines.length,
      rows_before: before[0]?.c ?? null,
    };

    if (APPLY && insertLines.length) {
      await conn.query(`SET FOREIGN_KEY_CHECKS=0`);
      await conn.query(`TRUNCATE TABLE \`${table}\``);
      for (const ins of insertLines) {
        await conn.query(ins);
      }
      await conn.query(`SET FOREIGN_KEY_CHECKS=1`);
      const [after] = await conn.query(`SELECT COUNT(*) AS c FROM \`${table}\``);
      report.tables[table].rows_after = after[0]?.c ?? null;
      report.tables[table].restored = true;
    }
  }

  // Always ensure rev589 schema pieces exist (idempotent migrations)
  if (APPLY) {
    const migDir = require("path").join(__dirname, "..", "sql", "migrations");
    for (const f of ["036_exam_batch_scope.sql", "035_public_resource_library.sql", "037_public_resource_marketplace.sql"]) {
      const sql = fs.readFileSync(require("path").join(migDir, f), "utf8");
      await conn.query(sql).catch((e) => {
        report.migration_errors = report.migration_errors || [];
        report.migration_errors.push({ file: f, error: e.message });
      });
    }
    const [scope] = await conn.query("SHOW TABLES LIKE 'exam_batch_scope'");
    report.exam_batch_scope = scope.length ? "EXISTS" : "MISSING";
  }

  console.log(JSON.stringify(report, null, 2));
  await conn.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
