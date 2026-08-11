#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const rows = await query(
    `SELECT id, full_name, stream, grade, admission_number FROM learners
     WHERE institution_id=3 AND grade='Grade 9' AND (
       full_name LIKE '%FRANK%ODHIAMBO%' OR full_name LIKE '%FRANK ODHIAMBO%'
     )`
  );
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
