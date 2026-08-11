#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const rows = await query(
    `SELECT l.full_name, l.stream,
            MAX(CASE WHEN m.learning_area='English Grammar' THEN m.marks END) pp1,
            MAX(CASE WHEN m.learning_area='English Composition' THEN m.marks END) pp2,
            MAX(CASE WHEN m.learning_area='English Literature' THEN m.marks END) tot
     FROM learners l
     JOIN exam_marks_records m ON m.learner_id=l.id AND m.batch_id=56 AND m.institution_id=3
     WHERE l.grade='Grade 9' AND l.status='Active'
       AND m.learning_area IN ('English Grammar','English Composition','English Literature')
     GROUP BY l.id, l.full_name, l.stream
     HAVING tot=100
     ORDER BY l.full_name`
  );
  rows.forEach((r) => {
    const sum = Number(r.pp1 || 0) + Number(r.pp2 || 0);
    const ok = Math.abs(sum - 100) < 0.05;
    console.log(`${ok ? "OK" : "FIX"} | ${r.full_name} | ${r.stream} | PP1=${r.pp1} PP2=${r.pp2} TOT=${r.tot} sum=${sum}`);
  });
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
