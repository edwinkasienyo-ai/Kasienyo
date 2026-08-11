#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

const WANYAMA_INST = Number(process.env.WANYAMA_INSTITUTION_ID || 4);
const WANYAMA_LAS = [
  "English/KSL",
  "Kiswahili/KSL",
  "Mathematics",
  "Integrated Science",
  "Social Studies",
  "Religious Education",
  "Agriculture and Nutrition",
  "Pre-Technical Studies",
  "Creative Arts and Sports"
];

(async () => {
  const streams = await query(
    `SELECT stream, COUNT(*) AS n FROM learners
     WHERE institution_id = ? AND grade = 'Grade 9' AND status = 'Active'
     GROUP BY stream ORDER BY stream`,
    [WANYAMA_INST]
  );
  const batches = await query(
    `SELECT id, batch_number, grade, term, academic_year, status
     FROM exam_batch_numbers WHERE institution_id = ?
     ORDER BY id DESC LIMIT 10`,
    [WANYAMA_INST]
  );
  const batchId = batches[0]?.id;
  let coverage = null;
  if (batchId) {
    const marks = await query(
      `SELECT COALESCE(NULLIF(TRIM(r.stream), ''), l.stream) AS stream,
              m.learning_area, COUNT(*) AS n
       FROM exam_marks_records m
       INNER JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       LEFT JOIN exam_candidate_registrations r
         ON r.institution_id = m.institution_id AND r.batch_id = m.batch_id AND r.learner_id = m.learner_id
       WHERE m.institution_id = ? AND m.batch_id = ? AND l.grade = 'Grade 9'
       GROUP BY stream, m.learning_area
       ORDER BY stream, m.learning_area`,
      [WANYAMA_INST, batchId]
    );
    coverage = { batch_id: batchId, batch_number: batches[0].batch_number, marks };
  }
  console.log(JSON.stringify({ institution_id: WANYAMA_INST, streams, batches, coverage }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
