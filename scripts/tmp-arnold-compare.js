#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  for (const bid of [51, 56]) {
    const bn = (await query(`SELECT batch_number FROM exam_batch_numbers WHERE id=?`, [bid]))[0]?.batch_number;
    const a = await query(
      `SELECT m.learning_area, m.marks FROM exam_marks_records m
       JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=3 AND m.batch_id=? AND l.full_name='ARNOLD ODHIAMBO' ORDER BY m.learning_area`,
      [bid]
    );
    console.log(`\nBatch #${bid} ${bn} — ARNOLD ODHIAMBO (${a.length} rows):`);
    a.forEach((r) => console.log(`  ${r.learning_area}: ${r.marks}`));
  }
  const blueEng56 = await query(
    `SELECT COUNT(*) c FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9' AND l.stream='Blue'
       AND m.learning_area IN ('English Grammar','English Composition','English Literature')`
  );
  const blueEng51 = await query(
    `SELECT COUNT(*) c FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=3 AND m.batch_id=51 AND l.grade='Grade 9' AND l.stream='Blue'
       AND m.learning_area IN ('English Grammar','English Composition','English Literature')`
  );
  console.log(`\nBlue English component rows: batch56=${blueEng56[0].c}, batch51=${blueEng51[0].c}`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
