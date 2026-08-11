#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  for (const bid of [56, 51]) {
    const b = await query(`SELECT batch_number FROM exam_batch_numbers WHERE id=?`, [bid]);
    const s = await query(
      `SELECT l.grade, COUNT(DISTINCT m.learning_area) las, COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=3 AND m.batch_id=?
       GROUP BY l.grade ORDER BY l.grade`,
      [bid]
    );
    console.log(`\nBatch #${bid} ${b[0]?.batch_number}:`);
    s.forEach((r) => console.log(`  ${r.grade}: ${r.rows} rows, ${r.learners} learners, ${r.las} LAs`));
    const tot = await query(`SELECT COUNT(*) c FROM exam_marks_records WHERE institution_id=3 AND batch_id=?`, [bid]);
    console.log(`  TOTAL rows: ${tot[0].c}`);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
