#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const params = [3];
  const sql = `SELECT b.id, b.institution_id, b.batch_number, b.grade, b.term, b.exam_session,
                      b.academic_year, b.status, b.created_at, b.updated_at, b.created_by,
                      u.full_name AS created_by_name
               FROM exam_batch_numbers b
               INNER JOIN (
                 SELECT id FROM exam_batch_numbers
                 WHERE institution_id = ? AND status IN ('active','inactive')
                 ORDER BY id DESC LIMIT 500
               ) pick ON pick.id = b.id
               LEFT JOIN users u ON u.id = b.created_by`;
  const t0 = Date.now();
  const rows = await query(sql, params);
  console.log("no batch_json, no outer order:", rows.length, "ms", Date.now() - t0);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
