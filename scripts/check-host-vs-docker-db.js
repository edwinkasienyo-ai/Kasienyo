#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

function parseJson(val) {
  if (!val) return null;
  if (typeof val === "object") return val;
  try { return JSON.parse(val); } catch { return null; }
}

(async () => {
  const dbHost = process.env.DB_HOST || process.env.DATABASE_HOST || "?";
  const timetables = await query(
    `SELECT id, institution_id, batch_id, status FROM exam_timetable_schedules WHERE status != 'archived' ORDER BY id DESC LIMIT 10`
  );
  const batches = await query(
    `SELECT id, batch_number, institution_id FROM exam_batch_numbers WHERE batch_number LIKE '%26-27-02-ET%' ORDER BY id`
  );
  let selSlots = 0;
  const sel = timetables.find((t) => Number(t.batch_id) === 56) || timetables[0];
  if (sel?.id) {
    const row = await query(`SELECT schedule_json FROM exam_timetable_schedules WHERE id = ?`, [sel.id]);
    selSlots = parseJson(row[0]?.schedule_json)?.slots?.length || 0;
  }
  console.log(JSON.stringify({
    db_host: dbHost,
    batch_count: batches.length,
    batches,
    timetable_count: timetables.length,
    timetables,
    sample_slot_count: selSlots
  }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
