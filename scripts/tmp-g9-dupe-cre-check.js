#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const dupes = await query(
    `SELECT l.id, l.full_name, l.stream, COUNT(m.id) mark_count,
            SUM(CASE WHEN m.learning_area LIKE '%Christian%' OR m.learning_area='Religious Education' THEN 1 ELSE 0 END) cre_count
     FROM learners l
     LEFT JOIN exam_marks_records m ON m.learner_id=l.id AND m.batch_id=56 AND m.institution_id=3
     WHERE l.institution_id=3 AND l.grade='Grade 9' AND l.status='Active'
       AND l.admission_number LIKE 'JOC/G9/%'
     GROUP BY l.id, l.full_name, l.stream
     HAVING mark_count > 0
     ORDER BY cre_count DESC, mark_count DESC`
  );
  console.log(`Active JOC/G9 dupes with marks: ${dupes.length}`);
  dupes.slice(0, 25).forEach((d) =>
    console.log(`  ${d.stream} ${d.full_name}: ${d.mark_count} marks (${d.cre_count} CRE)`)
  );

  const blueMissing = await query(
    `SELECT l.full_name FROM learners l
     WHERE l.institution_id=3 AND l.grade='Grade 9' AND l.stream='Blue' AND l.status='Active'
       AND l.admission_number NOT LIKE 'JOC/G9/%'
       AND NOT EXISTS (
         SELECT 1 FROM exam_marks_records m
         WHERE m.learner_id=l.id AND m.batch_id=56 AND m.learning_area='Social Studies'
           AND m.marks IS NOT NULL
       )
     ORDER BY l.full_name`
  );
  console.log(`\nBlue missing Social Studies (${blueMissing.length}):`);
  blueMissing.forEach((l) => console.log(`  ${l.full_name}`));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
