#!/usr/bin/env node
"use strict";
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const { query } = require("../src/config/db");

(async () => {
  const inst = await query(
    "SELECT id, institution_code, institution_name FROM institutions WHERE institution_code IN ('901/SS/001','900/CS/001')"
  );
  console.log("institutions", inst);
  for (const i of inst) {
    const [{ c: learners }] = await query(
      "SELECT COUNT(*) c FROM learners WHERE institution_id = ?",
      [i.id]
    );
    const [{ c: att }] = await query(
      "SELECT COUNT(*) c FROM attendance_records WHERE institution_id = ? AND DATE(attendance_date) = CURDATE()",
      [i.id]
    );
    const [{ c: vis }] = await query(
      "SELECT COUNT(*) c FROM imis_attendance_visitors WHERE institution_id = ? AND DATE(visit_date) = CURDATE()",
      [i.id]
    );
    const [{ c: adm }] = await query(
      "SELECT COUNT(*) c FROM admission_applications WHERE institution_id = ?",
      [i.id]
    );
    const [{ c: tt }] = await query(
      "SELECT COUNT(*) c FROM teacher_timetable WHERE institution_id = ?",
      [i.id]
    );
    const [{ c: learnerAtt }] = await query(
      "SELECT COUNT(*) c FROM attendance_records WHERE institution_id = ? AND DATE(attendance_date) = CURDATE() AND attendance_type = 'Learner'",
      [i.id]
    );
    console.log(i.institution_code, {
      learners,
      attToday: att,
      learnerAttToday: learnerAtt,
      visitorsToday: vis,
      admissions: adm,
      timetable: tt
    });
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
