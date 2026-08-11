#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL = 3;
const BATCH = 56;

(async () => {
  const noMarks = await query(
    `SELECT l.stream, COUNT(*) n FROM learners l
     LEFT JOIN exam_marks_records m ON m.learner_id=l.id AND m.batch_id=? AND m.institution_id=?
     WHERE l.institution_id=? AND l.grade='Grade 9' AND l.status='Active' AND m.id IS NULL
     GROUP BY l.stream ORDER BY l.stream`,
    [BATCH, JOEL, JOEL]
  );
  const samples = await query(
    `SELECT l.id, l.full_name, l.stream, l.admission_number FROM learners l
     LEFT JOIN exam_marks_records m ON m.learner_id=l.id AND m.batch_id=? AND m.institution_id=?
     WHERE l.institution_id=? AND l.grade='Grade 9' AND l.status='Active' AND m.id IS NULL
     ORDER BY l.stream, l.full_name LIMIT 40`,
    [BATCH, JOEL, JOEL]
  );
  console.log(JSON.stringify({ noMarks, samples }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
