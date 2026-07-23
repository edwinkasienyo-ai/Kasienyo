#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const rows = await query(
    `SELECT id, batch_id, status, JSON_LENGTH(schedule_json, '$.slots') AS n, updated_at
     FROM exam_timetable_schedules WHERE institution_id = 3 ORDER BY id DESC`
  );
  console.log("Before:", JSON.stringify(rows, null, 2));
  await query(
    `UPDATE exam_timetable_schedules SET status = 'archived', updated_at = NOW()
     WHERE institution_id = 3 AND id IN (5) AND status != 'archived'`
  );
  const after = await query(
    `SELECT id, batch_id, status, JSON_LENGTH(schedule_json, '$.slots') AS n
     FROM exam_timetable_schedules WHERE institution_id = 3 AND status != 'archived' ORDER BY id DESC`
  );
  console.log("Active after archive:", JSON.stringify(after, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
