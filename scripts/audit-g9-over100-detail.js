#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const rows = await query(
    `SELECT l.full_name, m.learning_area, m.marks FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=3 AND m.batch_id=56 AND l.full_name LIKE '%RALPH%'
     AND m.learning_area LIKE '%English%' ORDER BY m.learning_area`,
    []
  );
  const over = await query(
    `SELECT l.full_name, l.stream, m.learning_area, m.marks FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9' AND m.marks>100`,
    []
  );
  console.log(JSON.stringify({ ralph_english: rows, still_over100: over }, null, 2));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
