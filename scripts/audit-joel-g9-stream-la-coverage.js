#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL = 3;
const BATCH_ID = Number(process.env.BATCH_ID || 56);

(async () => {
  const batch = await query(`SELECT id, batch_number FROM exam_batch_numbers WHERE id=?`, [BATCH_ID]);
  const las = await query(
    `SELECT DISTINCT m.learning_area
     FROM exam_marks_records m
     INNER JOIN learners l ON l.id = m.learner_id
     WHERE m.institution_id = ? AND m.batch_id = ? AND l.grade = 'Grade 9'
     ORDER BY m.learning_area`,
    [JOEL, BATCH_ID]
  );
  const streams = ["Blue", "Orange", "Violet", "Yellow"];
  const coverage = {};
  for (const stream of streams) {
    const learners = await query(
      `SELECT id, full_name FROM learners
       WHERE institution_id=? AND grade='Grade 9' AND stream=? AND status='Active'`,
      [JOEL, stream]
    );
    const marks = await query(
      `SELECT m.learner_id, m.learning_area, m.marks, m.special_code
       FROM exam_marks_records m
       INNER JOIN learners l ON l.id = m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND l.stream=?`,
      [JOEL, BATCH_ID, stream]
    );
    const byLearner = {};
    marks.forEach((m) => {
      if (!byLearner[m.learner_id]) byLearner[m.learner_id] = {};
      byLearner[m.learner_id][m.learning_area] = m.marks ?? m.special_code;
    });
    const parentLas = [
      "English Grammar", "English Composition", "English Literature",
      "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
      "Mathematics", "Integrated Science", "Integrated Science Paper 1", "Integrated Science Paper 2",
      "Social Studies", "Christian Religious Education Activities", "Religious Education",
      "Agriculture and Nutrition", "Agriculture",
      "Pre-Technical Studies", "Pre-Technical Studies 2",
      "Creative Arts and Sports", "Creative Arts"
    ];
    const lasWithMarks = new Set(marks.map((m) => m.learning_area));
    coverage[stream] = {
      learners: learners.length,
      marks_rows: marks.length,
      learning_areas_with_marks: [...lasWithMarks].sort(),
      learning_areas_missing: parentLas.filter((la) => !lasWithMarks.has(la))
    };
  }
  console.log(JSON.stringify({ batch: batch[0], all_g9_las: las.map((r) => r.learning_area), coverage }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
