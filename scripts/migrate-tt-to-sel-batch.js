#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

async function main() {
  const batches = await query(
    `SELECT id, batch_number, grade FROM exam_batch_numbers
     WHERE institution_id = 3 AND batch_number LIKE '%02-ET%' ORDER BY id`
  );
  console.log("batches:", JSON.stringify(batches, null, 2));
  const sel = batches.find((b) => /ET-SEL-/i.test(b.batch_number));
  const all = batches.find((b) => /ET-ALL-/i.test(b.batch_number));
  const timetables = await query(
    `SELECT id, batch_id FROM exam_timetable_schedules WHERE institution_id = 3 AND status != 'archived'`
  );
  console.log("timetables:", JSON.stringify(timetables, null, 2));
  if (!sel || !timetables.length) {
    console.log("Nothing to migrate (sel=", !!sel, "tt=", timetables.length, ")");
    process.exit(0);
  }
  const ttId = timetables[0].id;
  await query(`UPDATE exam_timetable_schedules SET batch_id = ?, updated_at = NOW() WHERE id = ?`, [sel.id, ttId]);
  console.log(`Moved timetable ${ttId} to batch ${sel.batch_number} (id=${sel.id})`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
