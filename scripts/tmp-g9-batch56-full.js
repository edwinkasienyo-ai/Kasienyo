#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3;
const BATCH = 56;

(async () => {
  const batch = await query(`SELECT id, batch_number, term, exam_session, status FROM exam_batch_numbers WHERE id=?`, [BATCH]);
  console.log("Batch:", batch[0]);

  const las = await query(
    `SELECT m.learning_area, COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows,
            MIN(m.created_at) first_at, MAX(m.updated_at) last_at
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'
     GROUP BY m.learning_area ORDER BY m.learning_area`,
    [JOEL, BATCH]
  );
  console.log(`\nG9 distinct LAs: ${las.length}`);
  las.forEach((r) => console.log(`  ${r.learning_area}: ${r.learners} learners, ${r.mark_rows} rows (${r.first_at} - ${r.last_at})`));

  const tot = await query(
    `SELECT COUNT(*) c, COUNT(DISTINCT m.learner_id) learners
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
    [JOEL, BATCH]
  );
  console.log(`\nTotal G9 mark rows: ${tot[0].c}, learners with marks: ${tot[0].learners}`);

  // Sample Blue learner marks
  const sample = await query(
    `SELECT l.full_name, m.learning_area, m.marks, m.special_code
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND l.stream='Blue'
     ORDER BY l.full_name, m.learning_area LIMIT 40`,
    [JOEL, BATCH]
  );
  console.log("\nSample Blue marks (first 40 rows):");
  sample.forEach((r) => console.log(`  ${r.full_name} | ${r.learning_area}: ${r.marks ?? r.special_code}`));

  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
