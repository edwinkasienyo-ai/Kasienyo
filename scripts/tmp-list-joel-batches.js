#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const r = await query(
    `SELECT id, batch_number, status, term, exam_session
     FROM exam_batch_numbers WHERE institution_id=3 ORDER BY id`
  );
  console.log(JSON.stringify(r, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
