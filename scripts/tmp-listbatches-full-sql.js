#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const institutionId = 3;
  const params = [institutionId];
  const where = `WHERE institution_id = ? AND status IN ('active','inactive')`;
  const sql = `SELECT b.id, b.institution_id, b.batch_number, b.grade, b.term, b.exam_session,
                      b.academic_year, b.status, b.created_at, b.updated_at, b.created_by,
                      u.full_name AS created_by_name
               FROM exam_batch_numbers b
               INNER JOIN (
                 SELECT id FROM exam_batch_numbers
                 ${where}
                 ORDER BY id DESC
                 LIMIT 500
               ) pick ON pick.id = b.id
               LEFT JOIN users u ON u.id = b.created_by`;
  try {
    const rows = await query(sql, params);
    console.log("ok", rows.length, rows.slice(0, 3));
  } catch (e) {
    console.error("fail", e.message);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
