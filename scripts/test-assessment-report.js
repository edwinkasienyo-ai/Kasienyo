#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { buildLearnerExamScript } = require("../src/services/institutionExamScriptService");

(async () => {
  const rows = await query(
    "SELECT id, full_name FROM learners WHERE institution_id=4 AND full_name LIKE ? LIMIT 1",
    ["%ANNE AKINYI%"]
  );
  const id = rows[0]?.id;
  if (!id) {
    console.log("Learner not found");
    process.exit(1);
  }
  const script = await buildLearnerExamScript(query, 4, id, {
    exam_type: "End Term",
    term: "Term 2",
    academic_year: "2026/2027",
    batch_number: "26-27-02-ET-SEL-001"
  });
  const primary = script.primaryAssessmentKey;
  const summary = (script.learningAreas || []).map((row) => {
    const hit = (row.assessments || []).find((a) => a.key === primary);
    return { la: row.learning_area, score: hit?.score, pts: hit?.points };
  });
  console.log(JSON.stringify({
    learner: rows[0].full_name,
    primary,
    totalMarksScored: script.totalMarksScored,
    totalMarksOutOf: script.totalMarksOutOf,
    averageScore: script.averageScore,
    averagePoints: script.averagePoints,
    laCount: summary.length,
    learningAreas: summary
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
