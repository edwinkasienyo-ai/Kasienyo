#!/usr/bin/env node
"use strict";
const { query } = require("../src/config/db");
(async () => {
  const inst = 3;
  const total = await query("SELECT COUNT(*) AS n FROM learners WHERE institution_id = ?", [inst]);
  const statusBreak = await query(
    "SELECT COALESCE(status,'(null)') AS s, COUNT(*) AS c FROM learners WHERE institution_id = ? GROUP BY s ORDER BY c DESC LIMIT 10",
    [inst]
  );
  const grades = await query(
    `SELECT COALESCE(NULLIF(TRIM(grade), ''), 'Unassigned') AS g, COUNT(*) AS c
     FROM learners WHERE institution_id = ? GROUP BY g ORDER BY c DESC LIMIT 8`,
    [inst]
  );
  const teachers = await query("SELECT COUNT(*) AS n FROM teacher_profiles WHERE institution_id = ?", [inst]);
  const batches = await query(
    `SELECT id, batch_number, status, exam_session, term FROM exam_batch_numbers
     WHERE institution_id = ? ORDER BY updated_at DESC LIMIT 5`,
    [inst]
  );
  const marks = await query(
    `SELECT batch_id, COUNT(DISTINCT learner_id) AS learners FROM exam_marks_records
     WHERE institution_id = ? GROUP BY batch_id ORDER BY learners DESC LIMIT 5`,
    [inst]
  );
  console.log(JSON.stringify({ total: total[0].n, statusBreak, grades, teachers: teachers[0].n, batches, marks }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
