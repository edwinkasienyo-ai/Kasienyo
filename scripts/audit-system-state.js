#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const joel = 3;
  const wanyama = 4;
  const batches = await query(
    `SELECT id, batch_number, status, institution_id FROM exam_batch_numbers
     WHERE institution_id IN (?,?) ORDER BY institution_id, id DESC LIMIT 20`,
    [joel, wanyama]
  );
  const joelMarks = await query(
    `SELECT batch_id, COUNT(*) n, COUNT(DISTINCT learner_id) learners
     FROM exam_marks_records WHERE institution_id=? GROUP BY batch_id ORDER BY batch_id`,
    [joel]
  );
  const mod = await query(
    `SELECT batch_id, grade, status, processed_at
     FROM exam_moderation_batches WHERE institution_id=? ORDER BY id DESC LIMIT 5`,
    [joel]
  );
  const merit = await query(
    `SELECT batch_id, grade, generated_at
     FROM exam_merit_lists WHERE institution_id=? ORDER BY id DESC LIMIT 5`,
    [joel]
  );
  const wUsers = await query(
    `SELECT id, username, full_name, role, is_active, institution_id FROM users
     WHERE institution_id=? OR LOWER(full_name) LIKE '%wanyama%' OR LOWER(username) LIKE '%edwin%'
     ORDER BY institution_id, id`,
    [wanyama]
  );
  const wMarks = await query(
    `SELECT batch_id, COUNT(*) n FROM exam_marks_records WHERE institution_id=? GROUP BY batch_id`,
    [wanyama]
  );
  console.log(JSON.stringify({ batches, joelMarks, mod, merit, wUsers, wMarks }, null, 2));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
