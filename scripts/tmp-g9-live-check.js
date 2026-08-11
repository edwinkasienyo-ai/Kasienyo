#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3, BATCH = 56;

(async () => {
  const now = new Date().toISOString();
  console.log("Checked at:", now);

  const tot = await query(
    `SELECT COUNT(*) mark_rows, COUNT(DISTINCT m.learner_id) learners, COUNT(DISTINCT m.learning_area) las,
            MIN(m.created_at) first_at, MAX(m.updated_at) last_at
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
    [JOEL, BATCH]
  );
  console.log("\nG9 batch 56 totals:", tot[0]);

  const byStream = await query(
    `SELECT l.stream, COUNT(*) mark_rows, COUNT(DISTINCT m.learner_id) learners, COUNT(DISTINCT m.learning_area) las
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'
     GROUP BY l.stream`,
    [JOEL, BATCH]
  );
  console.log("\nBy stream:");
  byStream.forEach((r) => console.log(r));

  // Sample: Blue learner Abra Atieno - all marks
  const sample = await query(
    `SELECT m.learning_area, m.marks FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.full_name LIKE 'ABRA ATIENO%'`,
    [JOEL, BATCH]
  );
  console.log("\nABRA ATIENO marks:", sample);

  // Count non-empty cells per parent LA group for Blue
  const blueLearners = await query(
    `SELECT id FROM learners WHERE institution_id=? AND grade='Grade 9' AND stream='Blue' AND status='Active'`,
    [JOEL]
  );
  const eng = await query(
    `SELECT COUNT(DISTINCT m.learner_id) c FROM exam_marks_records m
     WHERE m.institution_id=? AND m.batch_id=? AND m.learning_area IN ('English Grammar','English Composition','English Literature')
       AND m.learner_id IN (${blueLearners.map(() => "?").join(",")})`,
    [JOEL, BATCH, ...blueLearners.map((l) => l.id)]
  );
  console.log("\nBlue learners with ANY English mark:", eng[0].c, "/ ", blueLearners.length);

  const allBatches = await query(
    `SELECT b.batch_number, COUNT(*) c, MAX(m.updated_at) last
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     JOIN exam_batch_numbers b ON b.id=m.batch_id
     WHERE m.institution_id=? AND l.grade='Grade 9'
     GROUP BY b.id, b.batch_number ORDER BY c DESC`,
    [JOEL]
  );
  console.log("\nG9 marks ALL batches:");
  allBatches.forEach((r) => console.log(r));

  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
