#!/usr/bin/env node
"use strict";
/**
 * Apply migration 029 including DELETE trigger (mysql2-safe).
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

async function main() {
  const db = process.env.DB_NAME || "iims_school_system";
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: db,
    multipleStatements: true
  });
  const baseSql = fs.readFileSync(
    path.join(__dirname, "..", "sql", "migrations", "029_exam_integrity_hardening.sql"),
    "utf8"
  );
  const statements = baseSql.split(";").map((s) => s.trim()).filter(Boolean);
  for (const stmt of statements) {
    try {
      await conn.query(stmt);
      console.log("OK:", stmt.slice(0, 60).replace(/\s+/g, " "));
    } catch (err) {
      const msg = String(err.message || "");
      if (msg.includes("Duplicate column") || msg.includes("Duplicate key")) {
        console.warn("SKIP (exists):", msg);
        continue;
      }
      throw err;
    }
  }
  await conn.query("SET SESSION log_bin_trust_function_creators = 1").catch(() => null);
  await conn.query("DROP TRIGGER IF EXISTS trg_exam_marks_records_before_delete");
  await conn.query(`
    CREATE TRIGGER trg_exam_marks_records_before_delete
    BEFORE DELETE ON exam_marks_records
    FOR EACH ROW
    INSERT INTO exam_marks_history
      (institution_id, batch_id, learner_id, learning_area, marks, special_code, entered_by, status, metadata_json, source_record_id, archive_reason)
    VALUES
      (OLD.institution_id, OLD.batch_id, OLD.learner_id, OLD.learning_area, OLD.marks, OLD.special_code, OLD.entered_by, OLD.status, OLD.metadata_json, OLD.id, 'delete_trigger')
  `);
  console.log("OK: DELETE trigger created");
  await conn.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
