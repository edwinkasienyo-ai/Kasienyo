#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  for (const instId of [3, 4]) {
    const inst = await query(`SELECT id, institution_name FROM institutions WHERE id=?`, [instId]);
    const streams = await query(
      `SELECT stream, COUNT(*) AS n FROM learners
       WHERE institution_id = ? AND grade = 'Grade 9' AND status = 'Active'
       GROUP BY stream ORDER BY stream`, [instId]
    );
    const batches = await query(
      `SELECT id, batch_number, grade, term, status FROM exam_batch_numbers
       WHERE institution_id = ? ORDER BY id DESC LIMIT 5`, [instId]
    );
    console.log("\n===", inst[0]?.institution_name, `(id ${instId}) ===`);
    console.log("G9 streams:", streams);
    console.log("Batches:", batches);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
