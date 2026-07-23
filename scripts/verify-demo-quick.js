#!/usr/bin/env node
"use strict";
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const { query } = require("../src/config/db");

(async () => {
  for (const code of ["901/SS/001", "900/CS/001"]) {
    const [i] = await query("SELECT id FROM institutions WHERE institution_code = ?", [code]);
    if (!i) {
      console.log(code, "NOT FOUND");
      continue;
    }
    const [{ c: learners }] = await query(
      "SELECT COUNT(*) c FROM learners WHERE institution_id = ?",
      [i.id]
    );
    const [{ c: att }] = await query(
      `SELECT COUNT(*) c FROM attendance_records
       WHERE institution_id = ? AND DATE(attendance_date) = CURDATE() AND attendance_type = 'Learner'`,
      [i.id]
    );
    const [{ c: staff }] = await query(
      `SELECT COUNT(*) c FROM attendance_records
       WHERE institution_id = ? AND DATE(attendance_date) = CURDATE() AND attendance_type = 'Teacher'`,
      [i.id]
    );
    const [{ c: vis }] = await query(
      `SELECT COUNT(*) c FROM imis_attendance_visitors
       WHERE institution_id = ? AND DATE(visit_date) = CURDATE()`,
      [i.id]
    );
    const [{ c: tt }] = await query(
      "SELECT COUNT(*) c FROM teacher_timetable WHERE institution_id = ?",
      [i.id]
    );
    const day = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][
      new Date().getDay()
    ];
    const [{ c: ttToday }] = await query(
      `SELECT COUNT(*) c FROM teacher_timetable
       WHERE institution_id = ? AND LOWER(day_of_week) = LOWER(?)`,
      [i.id, day]
    );
    const t1 = await query(
      `SELECT username, full_name FROM users
       WHERE institution_id = ? AND username IN ('t1.ss', 't1.cs')`,
      [i.id]
    );
    const gapDir = require("path").join(__dirname, "../_governance", String(i.id), "module-gap");
    const fs = require("fs");
    const gapExists = fs.existsSync(gapDir);
    console.log(code, {
      id: i.id,
      learners,
      learnerAttToday: att,
      teacherAttToday: staff,
      visitorsToday: vis,
      timetable: tt,
      todaySlots: ttToday,
      weekday: day,
      t1,
      moduleGapStore: gapExists
    });
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
