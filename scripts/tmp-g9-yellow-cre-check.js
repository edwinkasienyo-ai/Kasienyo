#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const yellowCre = await query(
    `SELECT l.full_name, m.marks, m.learning_area
     FROM learners l
     JOIN exam_marks_records m ON m.learner_id=l.id AND m.batch_id=56 AND m.institution_id=3
     WHERE l.institution_id=3 AND l.grade='Grade 9' AND l.stream='Yellow' AND l.status='Active'
       AND l.admission_number NOT LIKE 'JOC/G9/%'
       AND (m.learning_area LIKE '%Christian%' OR m.learning_area='Religious Education')
     ORDER BY l.full_name`
  );
  console.log(`Yellow canonical with CRE marks: ${yellowCre.length}`);
  yellowCre.slice(0, 5).forEach((r) => console.log(`  ${r.full_name}: ${r.marks} (${r.learning_area})`));

  const dupeCre = await query(
    `SELECT l.full_name, m.marks, m.learning_area
     FROM learners l
     JOIN exam_marks_records m ON m.learner_id=l.id AND m.batch_id=56 AND m.institution_id=3
     WHERE l.institution_id=3 AND l.grade='Grade 9' AND l.stream='Yellow' AND l.status='Active'
       AND l.admission_number LIKE 'JOC/G9/%'
       AND (m.learning_area LIKE '%Christian%' OR m.learning_area='Religious Education')
     ORDER BY l.full_name`
  );
  console.log(`\nYellow dupes with CRE marks: ${dupeCre.length}`);
  dupeCre.forEach((r) => console.log(`  ${r.full_name}: ${r.marks}`));

  const missing = await query(
    `SELECT l.full_name FROM learners l
     WHERE l.institution_id=3 AND l.grade='Grade 9' AND l.stream='Yellow' AND l.status='Active'
       AND l.admission_number NOT LIKE 'JOC/G9/%'
       AND NOT EXISTS (
         SELECT 1 FROM exam_marks_records m WHERE m.learner_id=l.id AND m.batch_id=56
           AND (m.learning_area LIKE '%Christian%' OR m.learning_area='Religious Education')
           AND m.marks IS NOT NULL
       )
     ORDER BY l.full_name`
  );
  console.log(`\nYellow missing CRE (${missing.length}):`);
  missing.forEach((l) => console.log(`  ${l.full_name}`));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
