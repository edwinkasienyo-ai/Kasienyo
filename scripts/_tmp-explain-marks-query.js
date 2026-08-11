#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const batchId = Number(process.argv[2] || 56);
  const institutionId = Number(process.argv[3] || 3);
  const sql = `EXPLAIN SELECT m.learner_id, m.learning_area, m.marks, m.special_code, m.status, m.entered_by, m.updated_at,
            m.metadata_json,
            COALESCE(u.full_name, u.username, '') AS entered_by_name,
            COALESCE(u.username, '') AS entered_by_username
     FROM exam_marks_records m
     LEFT JOIN users u ON u.id = m.entered_by
     WHERE m.institution_id=? AND m.batch_id=?`;
  const rows = await query(sql, [institutionId, batchId]);
  console.log(JSON.stringify({ batchId, institutionId, explain: rows }, null, 2));
  const count = await query(
    `SELECT COUNT(*) AS c FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  );
  console.log("row_count:", count[0]?.c);
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
