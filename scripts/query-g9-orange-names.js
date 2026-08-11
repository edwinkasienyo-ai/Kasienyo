#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  for (const n of ["POLICUP", "FLORENCE", "FLORANCE", "ARTHUR", "PAUL OKINYI"]) {
    const rows = await query(
      `SELECT id, full_name, stream FROM learners WHERE institution_id=3 AND grade='Grade 9'
       AND UPPER(full_name) LIKE ? ORDER BY stream`,
      [`%${n}%`]
    );
    console.log(n, rows);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
