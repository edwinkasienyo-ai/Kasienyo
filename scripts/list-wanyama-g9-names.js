#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const names = await query(
    `SELECT full_name, stream FROM learners WHERE institution_id=4 AND grade='Grade 9' ORDER BY full_name`
  );
  console.log(JSON.stringify(names, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
