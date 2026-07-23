#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const batchId = 83;
  const checks = [
    ["Grade 8", "Orange", "English Grammar"],
    ["Grade 8", "Orange", "English Composition"],
    ["Grade 8", "Blue", "English Grammar"],
    ["Grade 9", "Yellow", "English Grammar"],
    ["Grade 9", "Orange", "Agriculture and Nutrition"]
  ];
  for (const [grade, stream, la] of checks) {
    const r = await query(
      `SELECT COUNT(1) AS c FROM exam_marks_records m
       JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=3 AND m.batch_id=? AND l.grade=? AND l.stream=? AND m.learning_area=?`,
      [batchId, grade, stream, la]
    );
    console.log(`${grade} ${stream} ${la}: ${r[0].c} marks`);
  }
  const sample = await query(
    `SELECT l.full_name, l.grade, l.stream, m.learning_area, m.marks
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=3 AND m.batch_id=83 AND l.full_name IN ('Alice Kate','ANDY FIDEL','BRAMMY WARREN')
     ORDER BY l.full_name, m.learning_area`
  );
  console.log("\nSample rows:");
  sample.forEach((s) => console.log(`  ${s.full_name} | ${s.learning_area} = ${s.marks}`));
  process.exit(0);
})();
