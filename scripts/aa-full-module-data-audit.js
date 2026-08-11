#!/usr/bin/env node
"use strict";
/**
 * Full AA module data audit — verifies batches, preferred scope, and data per primary tab.
 */
const { query } = require("../src/config/db");
const scopeCatalog = require("../src/services/assessmentAcademic/scopeCatalogService");
const { fetchScopedMarks } = require("../src/services/assessmentAcademic/scopedMarksService");
const { runAutomaticGrading } = require("../src/services/assessmentAcademic/automaticGradingService");

const INSTITUTION_ID = Number(process.env.INSTITUTION_ID || 3);

async function auditScope(label, batchId, grade) {
  const summary = await scopeCatalog.getPerformanceSummary(query, {
    institutionId: INSTITUTION_ID,
    batchId,
    grade,
    stream: ""
  });
  const marks = await fetchScopedMarks(query, {
    institutionId: INSTITUTION_ID,
    batchId,
    grade,
    onlyWithMarks: false
  });
  const grading = await runAutomaticGrading(query, {
    institutionId: INSTITUTION_ID,
    batchId,
    grade
  });
  console.log(`\n=== ${label} (batch ${batchId}, ${grade}) ===`);
  console.log({
    batch_id: batchId,
    grade,
    registered: summary.registered_learners,
    with_marks: summary.learners_with_marks,
    completion_pct: summary.marks_completion_pct,
    mean: summary.mean_mark,
    learning_areas: marks.learningAreas.length,
    learners_loaded: marks.learners.length,
    graded: grading.learner_count
  });
  return {
    ok: summary.registered_learners > 0 && marks.learningAreas.length > 0,
    summary,
    marks,
    grading
  };
}

async function main() {
  console.log("Institution:", INSTITUTION_ID);
  const batches = await scopeCatalog.listBatches(query, INSTITUTION_ID);
  console.log("\n=== Batches ===");
  batches.forEach((b) => {
    console.log(
      `${b.id}\t${b.batch_number}\t${b.status}\treg=${b.registrations || 0}\tmarks=${b.learners_with_marks || 0}`
    );
  });

  const preferred = await scopeCatalog.resolvePreferredScope(query, INSTITUTION_ID);
  console.log("\n=== Preferred scope ===");
  console.log(preferred);

  const primary = await auditScope("Primary tabs default", preferred.batch_id, preferred.grade);

  if (preferred.batch_id !== 56) {
    const g9 = await scopeCatalog.listGradesForBatch(query, INSTITUTION_ID, 56);
    const g9grade = g9.find((g) => /grade\s*9/i.test(g.grade))?.grade || "Grade 9";
    await auditScope("Joel batch 56 fallback", 56, g9grade);
  }

  const failed = [];
  if (!batches.length) failed.push("No batches returned");
  if (!preferred.batch_id) failed.push("No preferred batch");
  if (!primary.ok) failed.push("Preferred scope has no registered learners or learning areas");

  console.log("\n=== Result ===");
  if (failed.length) {
    console.error("FAIL:", failed.join("; "));
    process.exit(1);
  }
  console.log("PASS — data available for AA primary tabs at preferred scope");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
