#!/usr/bin/env node
"use strict";
/**
 * Ensure Joel has 4 batches + Wanyama 1; audit marks; create Mid Term batch if missing.
 * Usage: node scripts/restore-joel-wanyama-four-batches.js [--apply]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");

const APPLY = process.argv.includes("--apply");
const JOEL = 3;
const WANYAMA = 4;

const JOEL_BATCHES = [
  {
    key: "t1_et",
    id: 57,
    batch_number: "042/CS/001-A-26-27-01-ET-ALL",
    academic_year: "2026/2027",
    term: "Term 1",
    exam_session: "End Term",
    grade: "All"
  },
  {
    key: "t2_hs",
    id: 32,
    batch_number: "042/CS/001-A-26-27-02-HS-G9",
    academic_year: "2026/2027",
    term: "Term 2",
    exam_session: "Head Start",
    grade: "Grade 9"
  },
  {
    key: "t2_mt",
    batch_number: "042/CS/001-A-26-27-02-MT-ALL",
    academic_year: "2026/2027",
    term: "Term 2",
    exam_session: "Mid Term",
    grade: "All"
  },
  {
    key: "t2_et",
    id: 56,
    batch_number: "042/CS/001-A-26-27-02-ET-SEL",
    academic_year: "2026/2027",
    term: "Term 2",
    exam_session: "End Term 2",
    grade: "All"
  }
];

const WANYAMA_BATCH = {
  id: 58,
  batch_number: "043/CS/001-A-26-27-02-ET-G789",
  academic_year: "2026/2027",
  term: "Term 2",
  exam_session: "End Term 2",
  grade: "Grade 7-9"
};

async function upsertBatch(institutionId, spec) {
  if (spec.id) {
    const rows = await query(`SELECT id FROM exam_batch_numbers WHERE id=? AND institution_id=?`, [
      spec.id,
      institutionId
    ]);
    if (rows.length) {
      if (APPLY) {
        await query(
          `UPDATE exam_batch_numbers SET batch_number=?, academic_year=?, term=?, exam_session=?, grade=?, status='inactive' WHERE id=? AND institution_id=?`,
          [spec.batch_number, spec.academic_year, spec.term, spec.exam_session, spec.grade, spec.id, institutionId]
        );
      }
      return spec.id;
    }
  }
  const existing = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [institutionId, spec.batch_number]
  );
  if (existing[0]?.id) return existing[0].id;
  if (!APPLY) {
    console.log(`  [dry-run] would INSERT batch ${spec.batch_number}`);
    return null;
  }
  const ins = await query(
    `INSERT INTO exam_batch_numbers (institution_id, batch_number, academic_year, term, exam_session, grade, status, batch_json, created_at)
     VALUES (?,?,?,?,?,?, 'inactive', ?, NOW())`,
    [
      institutionId,
      spec.batch_number,
      spec.academic_year,
      spec.term,
      spec.exam_session,
      spec.grade,
      JSON.stringify({
        academic_year: spec.academic_year,
        term: spec.term,
        exam_session: spec.exam_session,
        grade: spec.grade,
        source: "restore-joel-wanyama-four-batches"
      })
    ]
  );
  return ins.insertId;
}

async function countMarks(institutionId, batchId) {
  if (!batchId) return { marks: 0, learners: 0, regs: 0 };
  const m = await query(
    `SELECT COUNT(*) n, COUNT(DISTINCT learner_id) learners FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  );
  const r = await query(
    `SELECT COUNT(*) n FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  );
  return { marks: Number(m[0]?.n || 0), learners: Number(m[0]?.learners || 0), regs: Number(r[0]?.n || 0) };
}

async function moderationSize(institutionId, batchId) {
  if (!batchId) return 0;
  const rows = await query(
    `SELECT CHAR_LENGTH(COALESCE(marks_json,'')) len FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? LIMIT 1`,
    [institutionId, batchId]
  );
  return Number(rows[0]?.len || 0);
}

(async () => {
  console.log(`[restore] ${APPLY ? "APPLY" : "DRY-RUN"} Joel 4 batches + Wanyama 1\n`);

  const report = { joel: [], wanyama: null, created: [] };

  for (const spec of JOEL_BATCHES) {
    const id = await upsertBatch(JOEL, spec);
    if (id && !spec.id) report.created.push({ institution_id: JOEL, batch_number: spec.batch_number, id });
    const stats = await countMarks(JOEL, id || spec.id);
    const mod = await moderationSize(JOEL, id || spec.id);
    report.joel.push({
      key: spec.key,
      batch_id: id || spec.id,
      batch_number: spec.batch_number,
      term: spec.term,
      exam_session: spec.exam_session,
      ...stats,
      moderation_json_bytes: mod
    });
    console.log(
      `Joel ${spec.key}: batch ${id || spec.id || "NEW"} ${spec.batch_number} | marks=${stats.marks} learners=${stats.learners} regs=${stats.regs} mod=${mod}`
    );
  }

  await upsertBatch(WANYAMA, WANYAMA_BATCH);
  const wStats = await countMarks(WANYAMA, WANYAMA_BATCH.id);
  report.wanyama = { ...WANYAMA_BATCH, ...wStats };
  console.log(
    `\nWanyama: batch ${WANYAMA_BATCH.id} ${WANYAMA_BATCH.batch_number} | marks=${wStats.marks} learners=${wStats.learners}`
  );

  const out = path.join(__dirname, "data", "joel-wanyama-batch-audit.json");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), apply: APPLY, report }, null, 2));
  console.log(`\nAudit written: ${out}`);
  console.log("\nNOTE: Joel marks are currently consolidated on batch 56 (ET-SEL).");
  console.log("Batch 32 (Head Start) has moderation JSON but 0 exam_marks_records.");
  console.log("Term 1 (57) and Mid Term need marks re-linked or imported from source CSVs.");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
