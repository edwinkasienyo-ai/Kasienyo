#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const r = await query(
    `SELECT id, full_name, stream, admission_number FROM learners
     WHERE institution_id=3 AND grade='Grade 9' AND status='Active'
     AND (full_name LIKE '%NDEGE%' OR full_name LIKE '%BRIGHT%' OR full_name LIKE '%NAPHT%'
       OR full_name LIKE '%NAFTAL%' OR full_name LIKE '%VIDAH%' OR full_name LIKE '%WHITE%'
       OR full_name LIKE '%VEAL%' OR full_name LIKE '%ROZY%')
     ORDER BY stream, full_name`
  );
  console.log(JSON.stringify(r, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
