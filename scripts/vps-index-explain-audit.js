#!/usr/bin/env node
"use strict";
/**
 * Index + EXPLAIN audit for multi-tenant exam queries (run on VPS or locally with DB creds).
 * Usage: node scripts/vps-index-explain-audit.js [--institution_id=3] [--batch_id=56]
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const { query } = require("../src/config/db");

const institutionId = Number(process.argv.find((a) => a.startsWith("--institution_id="))?.split("=")[1] || 3);
const batchId = Number(process.argv.find((a) => a.startsWith("--batch_id="))?.split("=")[1] || 56);
const grade = process.argv.find((a) => a.startsWith("--grade="))?.split("=")[1] || "Grade 9";

const INDEX_TABLES = ["exam_marks_records", "learners", "exam_batch_numbers", "exam_candidate_registrations"];

const EXPLAIN_QUERIES = [
  {
    name: "marks_entry_fetch",
    sql: `EXPLAIN SELECT id, learner_id, learning_area, marks, status
          FROM exam_marks_records
          WHERE institution_id = ? AND batch_id = ? AND status != 'archived'
          LIMIT 500`,
    params: [institutionId, batchId]
  },
  {
    name: "marks_by_la",
    sql: `EXPLAIN SELECT learner_id, learning_area, marks
          FROM exam_marks_records
          WHERE institution_id = ? AND batch_id = ? AND learning_area = ?
          LIMIT 200`,
    params: [institutionId, batchId, "Mathematics"]
  },
  {
    name: "nominal_roll",
    sql: `EXPLAIN SELECT learner_id, grade, stream, status
          FROM exam_candidate_registrations
          WHERE institution_id = ? AND batch_id = ? AND grade = ?
          LIMIT 500`,
    params: [institutionId, batchId, grade]
  },
  {
    name: "learners_grade_stream",
    sql: `EXPLAIN SELECT id, full_name, grade, stream
          FROM learners
          WHERE institution_id = ? AND grade = ? AND status = 'active'
          ORDER BY full_name
          LIMIT 500`,
    params: [institutionId, grade]
  },
  {
    name: "list_batches",
    sql: `EXPLAIN SELECT id, batch_number, grade, status
          FROM exam_batch_numbers
          WHERE institution_id = ? AND status = 'active'
          ORDER BY created_at ASC
          LIMIT 500`,
    params: [institutionId]
  }
];

function summarizeExplain(rows) {
  const row = Array.isArray(rows) ? rows[0] : rows;
  if (!row) return { ok: false, detail: "no plan" };
  const type = String(row.type || row.select_type || "");
  const key = row.key || row.possible_keys || "";
  const extra = String(row.Extra || row.extra || "");
  const usesIndex = type !== "ALL" || /Using index/i.test(extra);
  return {
    ok: usesIndex && !/Using filesort/i.test(extra) || /Using index/i.test(extra),
    type,
    key: key || null,
    rows: row.rows ?? row.estimated_rows ?? null,
    extra: extra || null
  };
}

async function showIndexes(table) {
  const rows = await query(`SHOW INDEX FROM \`${table}\``).catch(() => []);
  const names = [...new Set(rows.map((r) => r.Key_name))];
  console.log(`\n--- INDEX ${table} (${names.length} keys) ---`);
  for (const name of names) {
    const cols = rows.filter((r) => r.Key_name === name).map((r) => r.Column_name);
    console.log(`  ${name}: (${cols.join(", ")})`);
  }
  const instComposite = rows.some(
    (r) => r.Column_name === "institution_id" && names.includes(r.Key_name)
  );
  if (!instComposite) {
    console.warn(`  WARN: no index starting with institution_id on ${table}`);
  }
}

async function main() {
  console.log(`=== VPS INDEX/EXPLAIN AUDIT inst=${institutionId} batch=${batchId} ===`);
  for (const table of INDEX_TABLES) {
    await showIndexes(table);
  }
  console.log("\n--- EXPLAIN (5 heaviest patterns) ---");
  let failures = 0;
  for (const q of EXPLAIN_QUERIES) {
    const rows = await query(q.sql, q.params);
    const summary = summarizeExplain(rows);
    console.log(`\n${q.name}: ${summary.ok ? "OK" : "NEEDS REVIEW"}`);
    console.log(`  type=${summary.type} key=${summary.key} rows=${summary.rows}`);
    if (summary.extra) console.log(`  Extra: ${summary.extra}`);
    if (!summary.ok) failures += 1;
  }
  console.log(`\n=== Done: ${failures} query pattern(s) need index review ===`);
  process.exit(failures > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
