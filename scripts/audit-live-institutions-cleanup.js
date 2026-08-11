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
  const institutions = await query(
    "SELECT id, institution_name, institution_code FROM institutions ORDER BY id"
  );
  const batches = await query(
    `SELECT id, institution_id, batch_number, status, academic_year, term, exam_session, grade, batch_json, created_at
     FROM exam_batch_numbers WHERE institution_id IN (1,2,3,4) ORDER BY institution_id, id`
  );
  const marksByBatch = await query(
    `SELECT institution_id, batch_id, COUNT(*) AS mark_rows, COUNT(DISTINCT learner_id) AS learners,
            COUNT(DISTINCT learning_area) AS las
     FROM exam_marks_records WHERE institution_id IN (1,2,3,4)
     GROUP BY institution_id, batch_id ORDER BY institution_id, batch_id`
  );
  const instRefs = {};
  for (const id of [1, 2]) {
    const tables = [
      ["learners", "institution_id"],
      ["users", "institution_id"],
      ["exam_marks_records", "institution_id"],
      ["exam_batch_numbers", "institution_id"]
    ];
    instRefs[id] = {};
    for (const [table, col] of tables) {
      try {
        const rows = await query(`SELECT COUNT(*) AS n FROM ${table} WHERE ${col} = ?`, [id]);
        instRefs[id][table] = Number(rows[0]?.n || 0);
      } catch (_) {
        instRefs[id][table] = "err";
      }
    }
  }
  const enriched = batches.map((b) => {
    const j = parseJson(b.batch_json);
    const marks = marksByBatch.find((m) => Number(m.batch_id) === Number(b.id));
    return {
      ...b,
      batch_json: undefined,
      grades: j.grades || j.grade_list || (b.grade ? [b.grade] : []),
      assessment_session: j.assessment_session || j.exam_session || b.exam_session,
      session_label: j.session_label || j.assessment_type || "",
      marks_rows: marks?.mark_rows || 0,
      marks_learners: marks?.learners || 0
    };
  });
  console.log(JSON.stringify({ institutions, instRefs, batches: enriched, marksByBatch }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
