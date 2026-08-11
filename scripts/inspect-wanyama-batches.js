#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const institutionId = 4;
  const batches = await query(
    `SELECT id, batch_number, grade, term, exam_session, academic_year, status, created_at
     FROM exam_batch_numbers WHERE institution_id = ? ORDER BY id DESC`,
    [institutionId]
  );

  const marks = await query(
    `SELECT batch_id, COUNT(*) AS filled
     FROM exam_marks_records
     WHERE institution_id = ?
       AND (raw_score IS NOT NULL OR score IS NOT NULL OR mark IS NOT NULL OR total IS NOT NULL)
     GROUP BY batch_id`,
    [institutionId]
  ).catch(() => []);

  const allMarks = await query(
    `SELECT batch_id, COUNT(*) AS total FROM exam_marks_records WHERE institution_id = ? GROUP BY batch_id`,
    [institutionId]
  ).catch(() => []);

  const mod = await query(
    `SELECT batch_id, status, processed_at FROM exam_moderation_batches
     WHERE institution_id = ? ORDER BY id DESC`,
    [institutionId]
  ).catch(() => []);

  const sample = await query(
    `SELECT emr.batch_id, emr.learner_id, emr.subject_code, emr.raw_score, emr.score, l.full_name
     FROM exam_marks_records emr
     LEFT JOIN learners l ON l.id = emr.learner_id
     WHERE emr.institution_id = ?
     ORDER BY emr.id DESC LIMIT 15`,
    [institutionId]
  ).catch(() => []);

  process.stdout.write(JSON.stringify({
    institution_id: institutionId,
    batch_count: batches.length,
    batches,
    marks_filled_by_batch: marks,
    marks_total_by_batch: allMarks,
    moderation: mod,
    sample_marks: sample
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
