#!/usr/bin/env node
"use strict";
/** Ensure every learner with marks on active batches has a registration row (Joel Omino). */
require("dotenv").config();
const { query } = require("../src/config/db");
const { standardizeGradeLabel } = require("../src/utils/gradeLabels");

const INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

async function syncBatch(batchId) {
  const marks = await query(
    `SELECT DISTINCT m.learner_id, l.full_name, l.admission_number,
            COALESCE(NULLIF(TRIM(l.grade), ''), l.form_name) AS grade, l.stream
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id = ? AND m.batch_id = ?
       AND (m.marks IS NOT NULL OR m.special_code IN ('X','Y'))`,
    [INST, batchId]
  );
  let added = 0;
  for (const row of marks) {
    const grade = standardizeGradeLabel(row.grade) || row.grade;
    const existing = await query(
      `SELECT id, status FROM exam_candidate_registrations
       WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
      [INST, batchId, row.learner_id]
    );
    if (existing[0]) {
      if (!["registered", "confirmed", "active"].includes(String(existing[0].status || "").toLowerCase())) {
        await query(
          `UPDATE exam_candidate_registrations SET status='registered', grade=?, stream=?, updated_at=NOW() WHERE id=?`,
          [grade, row.stream, existing[0].id]
        );
      }
      continue;
    }
    await query(
      `INSERT INTO exam_candidate_registrations
       (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
       VALUES (?,?,?,?,?,?,?,?,1)`,
      [INST, batchId, row.learner_id, row.full_name, row.admission_number, grade, row.stream, "registered"]
    ).catch(() => null);
    added += 1;
  }
  return { marks: marks.length, added };
}

async function main() {
  const batches = await query(
    `SELECT id, batch_number, exam_session FROM exam_batch_numbers
     WHERE institution_id=? AND status='active' ORDER BY batch_number`,
    [INST]
  );
  console.log("[sync-roster] Active batches:", batches.length);
  for (const b of batches) {
    const r = await syncBatch(b.id);
    console.log(`  ${b.batch_number} (${b.exam_session}): ${r.marks} with marks, +${r.added} registrations`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
