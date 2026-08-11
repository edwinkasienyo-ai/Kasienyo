#!/usr/bin/env node
"use strict";
/**
 * Phase 1 — verify exam marks / entry-trail indexes on VPS.
 * Usage: node scripts/audit-exam-indexes-vps.js [institution_id] [batch_id] [learning_area]
 */
require("dotenv").config();
const { query } = require("../src/config/db");

async function showIndexes(table) {
  const rows = await query(`SHOW INDEX FROM ${table}`).catch(() => []);
  console.log(`\n=== ${table} indexes ===`);
  const seen = new Set();
  rows.forEach((r) => {
    const line = `${r.Key_name} (${r.Column_name}${r.Seq_in_index > 1 ? "" : ""})`;
    if (!seen.has(r.Key_name)) {
      seen.add(r.Key_name);
      console.log(" ", r.Key_name, "->", rows.filter((x) => x.Key_name === r.Key_name).map((x) => x.Column_name).join(", "));
    }
  });
  return rows;
}

async function main() {
  const institutionId = Number(process.argv[2] || 3);
  const batchId = Number(process.argv[3] || 58);
  const la = String(process.argv[4] || "English").trim();

  await showIndexes("exam_marks_records");
  await showIndexes("exam_marks_entry_trail");

  const explainMarks = await query(
    `EXPLAIN SELECT learner_id, learning_area, marks FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learning_area=? LIMIT 50`,
    [institutionId, batchId, la]
  ).catch((e) => [{ error: e.message }]);
  console.log("\n=== EXPLAIN exam_marks_records (inst, batch, la) ===");
  console.log(JSON.stringify(explainMarks, null, 2));

  const explainTrail = await query(
    `EXPLAIN SELECT id, created_at FROM exam_marks_entry_trail
     WHERE institution_id=? AND batch_id=? ORDER BY created_at DESC LIMIT 500`,
    [institutionId, batchId]
  ).catch((e) => [{ error: e.message }]);
  console.log("\n=== EXPLAIN exam_marks_entry_trail ===");
  console.log(JSON.stringify(explainTrail, null, 2));

  console.log("\nAUDIT_OK");
}

main().catch((err) => {
  console.error("AUDIT_FAIL:", err.message || err);
  process.exit(1);
});
