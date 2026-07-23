"use strict";

const fs = require("fs");
const path = require("path");

const MIGRATION_FILES = [
  path.join(__dirname, "..", "..", "sql", "migrations", "012_exam_phases_2_6_tables.sql"),
  path.join(__dirname, "..", "..", "sql", "migrations", "013_exam_command_center_tables.sql"),
  path.join(__dirname, "..", "..", "sql", "migrations", "014_exam_command_center_v2.sql"),
  path.join(__dirname, "..", "..", "sql", "migrations", "015_exam_registration_creation.sql"),
  path.join(__dirname, "..", "..", "sql", "migrations", "016_exam_planning_curriculum.sql"),
  path.join(__dirname, "..", "..", "sql", "migrations", "017_exam_workflow_pipeline.sql"),
  path.join(__dirname, "..", "..", "sql", "migrations", "018_exam_entry_authorizations.sql"),
  path.join(__dirname, "..", "..", "sql", "migrations", "019_exam_result_database.sql"),
  path.join(__dirname, "..", "..", "sql", "migrations", "020_class_teacher_assignments.sql"),
  path.join(__dirname, "..", "..", "sql", "migrations", "021_exam_marks_entry_trail.sql"),
  path.join(__dirname, "..", "..", "sql", "migrations", "027_exam_marks_manual_override.sql"),
  path.join(__dirname, "..", "..", "sql", "migrations", "028_exam_batch_inactive_status.sql")
];

let tablesEnsured = false;

async function ensureExamPhaseTables(query) {
  if (!query || tablesEnsured) return { ok: true, cached: true };
  let total = 0;
  for (const file of MIGRATION_FILES) {
    if (!fs.existsSync(file)) continue;
    const sql = fs.readFileSync(file, "utf8");
    const statements = sql
      .split(/;\s*\n/)
      .map((s) => s.replace(/--[^\n]*/g, "").trim())
      .filter((s) => s.length > 0);
    for (const stmt of statements) {
      try {
        await query(stmt);
      } catch (err) {
        const code = err?.code || err?.errno;
        const msg = String(err?.message || err || "");
        const benign =
          code === "ER_DUP_FIELDNAME" ||
          code === "ER_TABLE_EXISTS_ERROR" ||
          code === "ER_DUP_KEYNAME" ||
          code === 1060 ||
          code === 1050 ||
          code === 1061 ||
          /Duplicate column name/i.test(msg) ||
          /Duplicate key name/i.test(msg) ||
          /already exists/i.test(msg);
        if (!benign) throw err;
      }
    }
    total += statements.length;
  }
  tablesEnsured = true;
  return { ok: true, tables: total };
}

module.exports = { ensureExamPhaseTables };
