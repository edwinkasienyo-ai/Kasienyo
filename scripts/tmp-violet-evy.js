#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const rows = await query(
    `SELECT id, full_name FROM learners WHERE institution_id=3 AND grade='Grade 9' AND stream='Violet'
     AND (UPPER(full_name) LIKE '%EVY%' OR UPPER(full_name) LIKE '%EMMANUEL%')
     ORDER BY full_name`
  );
  console.log(rows);
  const blue = await query(
    `SELECT id, full_name FROM learners WHERE institution_id=3 AND grade='Grade 9' AND stream='Blue'
     AND (UPPER(full_name) LIKE '%ERICK%' OR UPPER(full_name) LIKE '%NICOLE%' OR UPPER(full_name) LIKE '%NAFT%' OR UPPER(full_name) LIKE '%NAPHT%')
     ORDER BY full_name`
  );
  console.log("blue", blue);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
