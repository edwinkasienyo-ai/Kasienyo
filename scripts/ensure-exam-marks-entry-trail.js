#!/usr/bin/env node
"use strict";
/**
 * Ensures exam_marks_entry_trail exists (migration 021) + idempotency_key column (028).
 * Idempotent — safe to run on every deploy.
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");

const ROOT = path.resolve(__dirname, "..");

async function columnExists(table, column) {
  const rows = await query(
    `SELECT COUNT(*) AS c FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  ).catch(() => [{ c: 0 }]);
  return Number(rows[0]?.c || 0) > 0;
}

async function tableExists(table) {
  const rows = await query(
    `SELECT COUNT(*) AS c FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [table]
  ).catch(() => [{ c: 0 }]);
  return Number(rows[0]?.c || 0) > 0;
}

async function applySqlFile(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    console.warn(`[ensure-trail] skip missing ${relPath}`);
    return false;
  }
  const sql = fs.readFileSync(full, "utf8");
  const statements = sql
    .split(";")
    .map((s) => s.replace(/--[^\n]*/g, "").trim())
    .filter((s) => s.length > 0);
  for (const stmt of statements) {
    try {
      await query(stmt);
      console.log("[ensure-trail] OK:", stmt.slice(0, 50).replace(/\s+/g, " "));
    } catch (err) {
      const msg = String(err?.message || err);
      if (/already exists|Duplicate column/i.test(msg)) continue;
      throw err;
    }
  }
  return true;
}

async function main() {
  const table = "exam_marks_entry_trail";
  if (!(await tableExists(table))) {
    console.log("[ensure-trail] applying 021_exam_marks_entry_trail.sql");
    await applySqlFile("sql/migrations/021_exam_marks_entry_trail.sql");
  } else {
    console.log("[ensure-trail] table exists");
  }

  if (!(await tableExists(table))) {
    throw new Error("exam_marks_entry_trail table still missing after 021 apply");
  }

  if (!(await columnExists(table, "idempotency_key"))) {
    console.log("[ensure-trail] adding idempotency_key column");
    try {
      await query(
        `ALTER TABLE exam_marks_entry_trail
         ADD COLUMN idempotency_key VARCHAR(64) NULL AFTER institution_id,
         ADD INDEX idx_marks_trail_idempotency (institution_id, idempotency_key, created_at)`
      );
    } catch (err) {
      const msg = String(err?.message || err);
      if (!/Duplicate column/i.test(msg)) throw err;
    }
  } else {
    console.log("[ensure-trail] idempotency_key column present");
  }

  const ok = (await tableExists(table)) && (await columnExists(table, "idempotency_key"));
  console.log(JSON.stringify({ ok, table, idempotency_key: ok }, null, 2));
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
