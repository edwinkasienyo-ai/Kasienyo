#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const rows = await query(
    `SELECT id, batch_id, status, JSON_LENGTH(schedule_json, '$.slots') AS n
     FROM exam_timetable_schedules WHERE institution_id = 3 ORDER BY id DESC`
  );
  console.log("All timetables:", JSON.stringify(rows, null, 2));
  const sel = await query(
    `SELECT t.id, t.batch_id, b.batch_number, JSON_LENGTH(t.schedule_json, '$.slots') AS n
     FROM exam_timetable_schedules t
     JOIN exam_batch_numbers b ON b.id = t.batch_id
     WHERE t.institution_id = 3 AND b.batch_number = '26-27-02-ET-SEL-001' AND t.status != 'archived'
     ORDER BY t.id DESC LIMIT 1`
  );
  console.log("SEL active:", JSON.stringify(sel, null, 2));
  if (sel[0]) {
    const full = await query(`SELECT schedule_json FROM exam_timetable_schedules WHERE id = ?`, [sel[0].id]);
    let sj = full[0].schedule_json;
    if (typeof sj === "string") sj = JSON.parse(sj);
    const g3 = (sj.slots || []).filter((s) => s.grade === "Grade 3");
    console.log("G3 slots:", g3.length);
    g3.forEach((s) => console.log(`  ${s.date} ${s.time_start}-${s.time_end} ${s.learning_area}`));
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
