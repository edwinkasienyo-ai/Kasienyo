#!/usr/bin/env node
"use strict";
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const { query } = require("../src/config/db");

(async () => {
  const instId = 3;
  const batchId = 83;
  const missing = await query(
    `SELECT DISTINCT m.learner_id, l.full_name, l.grade, l.stream,
            COUNT(DISTINCT m.learning_area) AS mark_rows,
            MAX(c.id) AS reg_id
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     LEFT JOIN exam_candidate_registrations c
       ON c.learner_id = m.learner_id AND c.institution_id = m.institution_id AND c.batch_id = m.batch_id
     WHERE m.institution_id = ? AND m.batch_id = ?
     GROUP BY m.learner_id, l.full_name, l.grade, l.stream
     HAVING reg_id IS NULL
     ORDER BY l.full_name
     LIMIT 20`,
    [instId, batchId]
  );
  console.log("learners_with_marks_no_reg", missing.length, JSON.stringify(missing.slice(0, 5), null, 2));

  const withCandidFromMarks = await query(
    `SELECT COUNT(DISTINCT learner_id) AS c FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND candidate_registration_id IS NOT NULL AND candidate_registration_id > 0`,
    [instId, batchId]
  );
  console.log("learners_with_candid_in_marks", withCandidFromMarks[0]);

  const batch = await query(`SELECT id, batch_number, session_id, grade FROM exam_batch_numbers WHERE id=?`, [batchId]);
  console.log("batch", batch[0]);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
