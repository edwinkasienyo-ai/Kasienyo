#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  // Arnold PDF shows Eng 33/27/60 - search batch 56 for these marks anywhere
  const hits = await query(
    `SELECT l.full_name, l.stream, m.learning_area, m.marks, m.updated_at
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9'
       AND ((m.learning_area LIKE 'English%' AND m.marks IN (33,27,60))
         OR (l.full_name LIKE '%ARNOLD%' AND m.learning_area LIKE 'English%'))
     ORDER BY l.full_name, m.learning_area`
  );
  console.log("English marks matching PDF Arnold (33/27/60) on batch 56:", hits.length);
  hits.forEach((r) => console.log(r));

  // Count Blue stream marks per component type on batch 56
  const blue = await query(
    `SELECT m.learning_area, COUNT(DISTINCT m.learner_id) c
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=3 AND m.batch_id=56 AND l.stream='Blue' AND l.grade='Grade 9'
     GROUP BY m.learning_area ORDER BY m.learning_area`
  );
  console.log("\nBatch 56 Blue stream - all LAs in DB:");
  blue.forEach((r) => console.log(`  ${r.learning_area}: ${r.c}`));

  // PDF says 299 G9 learners - count nominal roll batch 56
  const roll = await query(
    `SELECT COUNT(*) c FROM exam_candidate_registrations r
     JOIN learners l ON l.id=r.learner_id
     WHERE r.institution_id=3 AND r.batch_id=56 AND l.grade='Grade 9'`
  );
  const active = await query(
    `SELECT COUNT(*) c FROM learners WHERE institution_id=3 AND grade='Grade 9' AND status='Active'`
  );
  console.log("\nNominal roll G9 batch56:", roll[0].c, "| Active G9 learners:", active[0].c);

  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
