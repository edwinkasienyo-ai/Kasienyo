#!/usr/bin/env node
"use strict";
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const { query } = require("../src/config/db");

(async () => {
  const inst = await query(
    `SELECT id, institution_code, institution_name FROM institutions
     WHERE institution_code = '042/CS/001'
        OR institution_name LIKE '%Joel%Omino%'
        OR institution_name LIKE '%Joel Omino%'`
  );
  console.log(JSON.stringify({ institutions: inst }, null, 2));
  if (inst[0]) {
    const batches = await query(
      `SELECT id, batch_number, grade, exam_session FROM exam_batch_numbers
       WHERE institution_id = ? ORDER BY id DESC LIMIT 8`,
      [inst[0].id]
    );
    console.log(JSON.stringify({ batches }, null, 2));
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
