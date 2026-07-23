#!/usr/bin/env node
"use strict";
/** Apply sql/migrations/028_tier1_exam_remediation.sql via Node (no mysql CLI needed). */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query, pool } = require("../src/config/db");

async function main() {
  const sqlPath = path.join(__dirname, "..", "sql", "migrations", "028_tier1_exam_remediation.sql");
  const sql = fs.readFileSync(sqlPath, "utf8");
  const statements = sql
    .split(";")
    .map((s) => s.replace(/--[^\n]*/g, "").trim())
    .filter((s) => s.length > 0);
  for (const stmt of statements) {
    console.log("Running:", stmt.slice(0, 80).replace(/\s+/g, " ") + "...");
    await query(stmt);
  }
  const idx = await query(
    "SHOW INDEX FROM exam_merit_lists WHERE Key_name='uq_exam_merit_inst_batch_grade'"
  );
  console.log("UNIQUE index rows:", idx.length);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
