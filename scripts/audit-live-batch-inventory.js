#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

function parseJson(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return {};
  }
}

(async () => {
  const inst = await query(
    `SELECT id, institution_name, institution_code FROM institutions ORDER BY id`
  );
  for (const row of inst) {
    const id = row.id;
    const learners = await query(`SELECT COUNT(*) n FROM learners WHERE institution_id=?`, [id]);
    const users = await query(`SELECT COUNT(*) n FROM users WHERE institution_id=?`, [id]);
    const marks = await query(`SELECT COUNT(*) n FROM exam_marks_records WHERE institution_id=?`, [id]);
    const batches = await query(
      `SELECT id, batch_number, status, academic_year, term, exam_session, grade, batch_json, created_at
       FROM exam_batch_numbers WHERE institution_id=? ORDER BY id`,
      [id]
    );
    const batchMarks = await query(
      `SELECT batch_id, COUNT(*) AS mark_rows, COUNT(DISTINCT learner_id) AS learners
       FROM exam_marks_records WHERE institution_id=? GROUP BY batch_id ORDER BY batch_id`,
      [id]
    );
    const marksMap = Object.fromEntries(batchMarks.map((r) => [r.batch_id, r]));
    console.log("\n===", row.institution_name, `(id=${id}, ${row.institution_code}) ===`);
    console.log("learners:", learners[0]?.n, "users:", users[0]?.n, "marks:", marks[0]?.n);
    for (const b of batches) {
      const j = parseJson(b.batch_json);
      const m = marksMap[b.id] || { mark_rows: 0, learners: 0 };
      console.log(
        `  batch ${b.id} | ${b.batch_number} | ${b.status} | ${b.academic_year} | ${b.term} | ${b.exam_session} | grade=${b.grade || j.grade || "?"} | marks=${m.mark_rows}/${m.learners} | created=${b.created_at}`
      );
      if (j.assessment_session || j.grades || j.structure) {
        console.log("    json:", JSON.stringify({
          assessment_session: j.assessment_session,
          grades: j.grades,
          structure: j.structure,
          exam_session: j.exam_session
        }));
      }
    }
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
