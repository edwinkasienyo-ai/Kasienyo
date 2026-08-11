#!/usr/bin/env node
"use strict";
/** Schema audit + re-apply missing migrations (LOCAL only). */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

const MIG_DIR = path.join(__dirname, "..", "sql", "migrations");
const CHECK_TABLES = [
  "exam_batch_scope",
  "public_resource_library",
  "public_resource_users",
  "resource_purchases",
  "formative_assessments",
  "enterprise_communications_threads",
  "exam_marks_entry_trail",
];

const MIGRATION_ORDER = fs.readdirSync(MIG_DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort((a, b) => {
    const na = parseInt(a.match(/^(\d+)/)?.[1] || "999", 10);
    const nb = parseInt(b.match(/^(\d+)/)?.[1] || "999", 10);
    if (na !== nb) return na - nb;
    return a.localeCompare(b);
  });

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system",
    multipleStatements: true,
  });

  const report = { check_tables: {}, migrations: [], applied: [], skipped: [], errors: [] };

  for (const t of CHECK_TABLES) {
    const [rows] = await conn.query("SHOW TABLES LIKE ?", [t]);
    report.check_tables[t] = rows.length ? "EXISTS" : "MISSING";
  }

  for (const file of MIGRATION_ORDER) {
    const full = path.join(MIG_DIR, file);
    const sql = fs.readFileSync(full, "utf8");
    const createMatches = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS\s+`?(\w+)`?/gi)];
    const targets = createMatches.map((m) => m[1]);
    let status = "no_create_table";
    if (targets.length) {
      const missing = [];
      for (const t of targets) {
        const [rows] = await conn.query("SHOW TABLES LIKE ?", [t]);
        if (!rows.length) missing.push(t);
      }
      status = missing.length ? "needs_apply" : "applied";
      report.migrations.push({ file, targets, status, missing });
    } else {
      report.migrations.push({ file, targets: [], status: "index_or_alter_only" });
    }
  }

  const toApply = report.migrations.filter((m) => m.status === "needs_apply");
  if (process.argv.includes("--apply")) {
    for (const m of toApply) {
      try {
        const sql = fs.readFileSync(path.join(MIG_DIR, m.file), "utf8");
        await conn.query(sql);
        report.applied.push(m.file);
      } catch (err) {
        report.errors.push({ file: m.file, error: err.message });
      }
    }
    for (const t of CHECK_TABLES) {
      const [rows] = await conn.query("SHOW TABLES LIKE ?", [t]);
      report.check_tables_after = report.check_tables_after || {};
      report.check_tables_after[t] = rows.length ? "EXISTS" : "MISSING";
    }
  }

  console.log(JSON.stringify(report, null, 2));
  await conn.end();
  process.exit(report.errors.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
