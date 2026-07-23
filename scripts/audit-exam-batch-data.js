#!/usr/bin/env node
"use strict";
/** Print marks / registrations / moderation per active batch (Joel Omino). */
require("dotenv").config();
const { query } = require("../src/config/db");

const INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

async function main() {
  const batches = await query(
    `SELECT id, batch_number, exam_session, grade, status
     FROM exam_batch_numbers WHERE institution_id=? ORDER BY status, batch_number`,
    [INST]
  );
  console.log("[audit] institution", INST, "batches", batches.length);
  for (const b of batches) {
    const [marks, reg, mod] = await Promise.all([
      query(
        `SELECT COUNT(DISTINCT learner_id) AS learners, COUNT(*) AS mark_rows
         FROM exam_marks_records WHERE institution_id=? AND batch_id=?
           AND (marks IS NOT NULL OR special_code IN ('X','Y'))`,
        [INST, b.id]
      ),
      query(
        `SELECT COUNT(*) AS c FROM exam_candidate_registrations
         WHERE institution_id=? AND batch_id=? AND LOWER(TRIM(COALESCE(status,''))) IN ('registered','confirmed','active')`,
        [INST, b.id]
      ),
      query(
        `SELECT id, status, JSON_LENGTH(marks_json, '$.learners') AS mod_n
         FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
        [INST, b.id]
      ).catch(() => query(
        `SELECT id, status, NULL AS mod_n FROM exam_moderation_batches
         WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
        [INST, b.id]
      ))
    ]);
    console.log(
      `  ${b.batch_number} id=${b.id} ${b.exam_session} [${b.status}]`,
      `marks=${marks[0]?.learners || 0}/${marks[0]?.mark_rows || 0}`,
      `reg=${reg[0]?.c || 0}`,
      `mod=${mod[0]?.mod_n ?? "—"} (${mod[0]?.status || "none"})`
    );
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
