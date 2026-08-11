#!/usr/bin/env node
"use strict";
/** Compare Assessment & Academic scoped marks vs legacy nominal roll for Joel Omino batch 56 */
const { query } = require("../src/config/db");
const { fetchScopedMarks } = require("../src/services/assessmentAcademic/scopedMarksService");
const { runAutomaticGrading } = require("../src/services/assessmentAcademic/automaticGradingService");
const examWorkflow = require("../src/services/examWorkflowPipelineService");

const INSTITUTION_ID = 3;
const BATCH_ID = 56;
const GRADE = "Grade 9";

async function main() {
  const batchRow = await query(
    `SELECT id, batch_number, institution_id, grade, status FROM exam_batch_numbers WHERE id = ? AND institution_id = ? LIMIT 1`,
    [BATCH_ID, INSTITUTION_ID]
  ).catch(() => []);
  const grade = GRADE;

  console.log("=== SCOPE ===");
  console.log(JSON.stringify({ institution_id: INSTITUTION_ID, batch_id: BATCH_ID, grade, batch: batchRow[0] || null }, null, 2));

  const regCount = await query(
    `SELECT COUNT(*) AS c FROM exam_candidate_registrations WHERE institution_id = ? AND batch_id = ?`,
    [INSTITUTION_ID, BATCH_ID]
  );
  const marksCount = await query(
    `SELECT COUNT(DISTINCT learner_id) AS c FROM exam_marks_records WHERE institution_id = ? AND batch_id = ?`,
    [INSTITUTION_ID, BATCH_ID]
  );
  const markRowCount = await query(
    `SELECT COUNT(*) AS c FROM exam_marks_records WHERE institution_id = ? AND batch_id = ?`,
    [INSTITUTION_ID, BATCH_ID]
  );

  console.log("\n=== RAW TABLE COUNTS ===");
  console.log({
    registrations: Number(regCount[0]?.c || 0),
    distinct_learners_with_marks: Number(marksCount[0]?.c || 0),
    mark_rows: Number(markRowCount[0]?.c || 0)
  });

  const legacyRoll = await examWorkflow.listNominalRoll(query, INSTITUTION_ID, BATCH_ID, { grade });
  const scopedAll = await fetchScopedMarks(query, {
    institutionId: INSTITUTION_ID,
    batchId: BATCH_ID,
    grade
  });
  const scoped = await fetchScopedMarks(query, {
    institutionId: INSTITUTION_ID,
    batchId: BATCH_ID,
    grade,
    onlyWithMarks: true
  });
  const graded = await runAutomaticGrading(query, {
    institutionId: INSTITUTION_ID,
    batchId: BATCH_ID,
    grade
  });

  const legacyIds = new Set(legacyRoll.map((r) => Number(r.learner_id)).filter(Boolean));
  const newIds = new Set(scoped.learners.map((r) => Number(r.learner_id)).filter(Boolean));
  const onlyLegacy = [...legacyIds].filter((id) => !newIds.has(id));
  const onlyNew = [...newIds].filter((id) => !legacyIds.has(id));

  console.log("\n=== LEARNER COUNTS ===");
  console.log({
    legacy_nominal_roll: legacyRoll.length,
    new_scoped_all_registered: scopedAll.learners.length,
    new_scoped_with_marks: scoped.learners.length,
    new_automatic_grading: graded.learner_count,
    learning_areas: scoped.learningAreas.length
  });

  if (onlyLegacy.length || onlyNew.length) {
    console.log("\n=== ID DIFF (first 10 each) ===");
    console.log({ only_in_legacy: onlyLegacy.slice(0, 10), only_in_new: onlyNew.slice(0, 10) });
  }

  const sampleLegacy = legacyRoll.slice(0, 3).map((r) => ({
    learner_id: r.learner_id,
    name: r.learner_name || r.full_name,
    grade: r.grade,
    stream: r.stream
  }));
  const sampleNew = scoped.learners.slice(0, 3).map((r) => ({
    learner_id: r.learner_id,
    name: r.full_name,
    grade: r.grade,
    stream: r.stream,
    mark_count: Object.keys(r.marks || {}).length
  }));

  console.log("\n=== SAMPLE ROWS ===");
  console.log(JSON.stringify({ legacy: sampleLegacy, new: sampleNew }, null, 2));

  if (scoped.learners.length && legacyRoll.length) {
    const sharedId = [...legacyIds].find((id) => newIds.has(id));
    if (sharedId) {
      const legacyName = legacyRoll.find((r) => Number(r.learner_id) === sharedId)?.learner_name;
      const newMarks = scoped.learners.find((l) => l.learner_id === sharedId)?.marks || {};
      const gradedRow = graded.learners.find((l) => l.learner_id === sharedId);
      console.log("\n=== SHARED LEARNER MARK/GRADE SAMPLE ===");
      console.log(JSON.stringify({ learner_id: sharedId, name: legacyName, marks: newMarks, graded: gradedRow }, null, 2));
    }
  }

  process.exit(legacyRoll.length === scoped.learners.length && scoped.learners.length > 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
