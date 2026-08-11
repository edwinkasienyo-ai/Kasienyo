#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const institutionId = 3;
  const where = `WHERE institution_id = ? AND status IN ('active','inactive')`;
  const params = [institutionId];
  const sql = `SELECT b.id, b.batch_number, b.status
               FROM exam_batch_numbers b
               INNER JOIN (
                 SELECT id FROM exam_batch_numbers
                 ${where}
                 ORDER BY id DESC
                 LIMIT 500
               ) pick ON pick.id = b.id`;
  const rows = await query(sql, params);
  console.log("count", rows.length);
  console.log(JSON.stringify(rows.filter((r) => r.status === "active"), null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
