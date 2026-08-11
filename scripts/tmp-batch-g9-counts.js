#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const batches = await query(
    `SELECT b.id, b.batch_number, b.status, b.term,
            COUNT(DISTINCT m.learner_id) learners,
            COUNT(*) mark_rows
     FROM exam_batch_numbers b
     LEFT JOIN exam_marks_records m ON m.batch_id=b.id AND m.institution_id=b.institution_id
     LEFT JOIN learners l ON l.id=m.learner_id AND l.grade='Grade 9'
     WHERE b.institution_id=3
     GROUP BY b.id ORDER BY b.id DESC LIMIT 15`
  );
  console.log(JSON.stringify(batches, null, 2));
  const g9 = await query(
    `SELECT COUNT(DISTINCT l.id) c FROM learners l WHERE l.institution_id=3 AND l.grade='Grade 9' AND l.status='Active'`
  );
  console.log("G9 active learners:", g9[0].c);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
