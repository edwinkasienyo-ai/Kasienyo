#!/usr/bin/env node
"use strict";
/**
 * Verify batch 56 / Grade 9 data visible via AA APIs (same data UI should render).
 */
const { query } = require("../src/config/db");
const scopeCatalog = require("../src/services/assessmentAcademic/scopeCatalogService");
const { fetchScopedMarks } = require("../src/services/assessmentAcademic/scopedMarksService");
const { runAutomaticGrading } = require("../src/services/assessmentAcademic/automaticGradingService");

const INSTITUTION_ID = 3;
const BATCH_ID = 56;
const GRADE = "Grade 9";

async function main() {
  const [batchRow] = await query(
    `SELECT id, batch_number, academic_year, term, exam_session, grade, status FROM exam_batch_numbers WHERE institution_id=? AND id=? LIMIT 1`,
    [INSTITUTION_ID, BATCH_ID]
  );
  console.log("=== Batch identity ===");
  console.log(batchRow || "NOT FOUND");

  const summary = await scopeCatalog.getPerformanceSummary(query, {
    institutionId: INSTITUTION_ID,
    batchId: BATCH_ID,
    grade: GRADE,
    stream: ""
  });
  console.log("\n=== Performance summary ===");
  console.log(summary);

  const marks = await fetchScopedMarks(query, {
    institutionId: INSTITUTION_ID,
    batchId: BATCH_ID,
    grade: GRADE,
    onlyWithMarks: true
  });
  console.log("\n=== Marks grid sample (first 5 learners, first LA) ===");
  const la = marks.learningAreas[0];
  marks.learners.slice(0, 5).forEach((l) => {
    console.log({
      name: l.full_name,
      stream: l.stream,
      la,
      mark: l.marks?.[la]
    });
  });

  const grading = await runAutomaticGrading(query, {
    institutionId: INSTITUTION_ID,
    batchId: BATCH_ID,
    grade: GRADE
  });
  console.log("\n=== Automatic grading sample (top 5) ===");
  (grading.learners || []).slice(0, 5).forEach((l) => {
    console.log({ rank: l.rank, name: l.full_name, mean: l.mean, overall: l.overall });
  });
  console.log(`\nTotal graded: ${grading.learner_count}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
