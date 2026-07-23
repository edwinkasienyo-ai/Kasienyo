#!/usr/bin/env node
"use strict";

require("dotenv").config();
const { query } = require("../src/config/db");
const { STREAM_ORDER } = require("../src/services/joelOminoPdfParser");

const INSTITUTION_CODE = "042/CS/001";

function streamIdx(stream) {
  return STREAM_ORDER[stream] || 9;
}

(async () => {
  const inst = await query(`SELECT id, institution_name FROM institutions WHERE institution_code = ?`, [INSTITUTION_CODE]);
  const institutionId = inst[0]?.id;
  if (!institutionId) throw new Error("Joel Omino institution not found");

  const learners = await query(
    `SELECT id, full_name, grade, stream, admission_number
     FROM learners WHERE institution_id = ?
     ORDER BY grade, stream, full_name`,
    [institutionId]
  );

  const marks = await query(`SELECT COUNT(*) AS c FROM academic_marks WHERE institution_id = ?`, [institutionId]);
  const batches = await query(
    `SELECT id, batch_number, grade, academic_year, term, exam_session
     FROM exam_batch_numbers WHERE institution_id = ? ORDER BY grade`,
    [institutionId]
  );
  const merit = await query(`SELECT COUNT(*) AS c FROM exam_merit_lists WHERE institution_id = ?`, [institutionId]);

  const byGradeStream = {};
  learners.forEach((l) => {
    const key = `${l.grade}::${l.stream}`;
    byGradeStream[key] = (byGradeStream[key] || 0) + 1;
  });

  // Verify sort order in register sequence
  let sortOk = true;
  for (let i = 1; i < learners.length; i += 1) {
    const a = learners[i - 1];
    const b = learners[i];
    const ga = Number(String(a.grade).replace(/\D/g, "")) || 0;
    const gb = Number(String(b.grade).replace(/\D/g, "")) || 0;
    if (gb < ga) sortOk = false;
    if (gb === ga) {
      const sa = streamIdx(a.stream);
      const sb = streamIdx(b.stream);
      if (sb < sa) sortOk = false;
      if (sb === sa && b.full_name.localeCompare(a.full_name) < 0) sortOk = false;
    }
  }

  const alphaByStream = {};
  Object.keys(byGradeStream).forEach((key) => {
    const [grade, stream] = key.split("::");
    const names = learners.filter((l) => l.grade === grade && l.stream === stream).map((l) => l.full_name);
    const sorted = [...names].sort((x, y) => x.localeCompare(y));
    alphaByStream[key] = names.every((n, idx) => n === sorted[idx]);
  });

  console.log({
    institution: inst[0],
    total_learners: learners.length,
    academic_marks: marks[0]?.c,
    exam_batches: batches,
    merit_lists: merit[0]?.c,
    by_grade_stream: byGradeStream,
    register_sort_ok: sortOk,
    alphabetical_within_stream: alphaByStream
  });
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
