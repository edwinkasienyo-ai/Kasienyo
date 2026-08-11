#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const rows = await query(
    `SELECT l.id, l.full_name, COUNT(m.id) mark_count, SUM(m.marks) total
     FROM learners l
     LEFT JOIN exam_marks_records m ON m.learner_id=l.id AND m.batch_id=58
     WHERE l.institution_id=4 AND l.grade='Grade 7'
       AND (l.full_name LIKE '%MARION%' OR l.full_name='SHARON')
     GROUP BY l.id, l.full_name
     ORDER BY l.full_name`
  );
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
