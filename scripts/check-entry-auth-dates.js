#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const batches = await query(
    `SELECT id, batch_number, batch_json FROM exam_batch_numbers
     WHERE institution_id = 3 ORDER BY id DESC LIMIT 15`
  );
  for (const b of batches) {
    const ea = await query(
      `SELECT COUNT(*) AS c, MIN(entry_start) AS ws, MAX(entry_end) AS we
       FROM exam_entry_authorizations WHERE institution_id = 3 AND batch_id = ?`,
      [b.id]
    );
    let j = b.batch_json;
    if (typeof j === "string") {
      try { j = JSON.parse(j); } catch (_) { j = {}; }
    }
    console.log({
      id: b.id,
      batch: b.batch_number,
      entryAuth: ea[0],
      entryWindow: j?.entry_window || null
    });
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
