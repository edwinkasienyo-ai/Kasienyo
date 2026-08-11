#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const rows = await query(
    `SELECT full_name FROM learners WHERE institution_id=3 AND grade='Grade 9' AND stream='Blue'
     AND (UPPER(full_name) LIKE '%AMON%' OR UPPER(full_name) LIKE '%CLID%' OR UPPER(full_name) LIKE '%OTIENO%')
     ORDER BY full_name`
  );
  console.log(rows);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
