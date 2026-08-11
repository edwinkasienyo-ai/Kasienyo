#!/usr/bin/env node
"use strict";
/**
 * End-to-end marks round-trip: save → DB verify → reload → automatic grading
 * Joel Omino inst #3, batch #56, Grade 9
 */
const { query } = require("../src/config/db");
const examWorkflow = require("../src/services/examWorkflowPipelineService");
const { fetchScopedMarks } = require("../src/services/assessmentAcademic/scopedMarksService");
const { runAutomaticGrading } = require("../src/services/assessmentAcademic/automaticGradingService");

const INSTITUTION_ID = 3;
const BATCH_ID = 56;
const GRADE = "Grade 9";
const TEST_LA = "Mathematics";
const TEST_MARK = 77.5;

async function main() {
  const scoped = await fetchScopedMarks(query, {
    institutionId: INSTITUTION_ID,
    batchId: BATCH_ID,
    grade: GRADE,
    onlyWithMarks: true
  });
  const learner = scoped.learners[0];
  if (!learner) throw new Error("No learners with marks in scope");
  const learnerId = learner.learner_id;
  const before = learner.marks?.[TEST_LA];

  console.log("=== STEP 1: Target learner ===");
  console.log({ learner_id: learnerId, name: learner.full_name, stream: learner.stream, before_math: before });

  const tSave = Date.now();
  const saveBody = {
      batch_id: BATCH_ID,
      learner_id: learnerId,
      learning_area: TEST_LA,
      marks: TEST_MARK,
      grade: GRADE,
      stream: learner.stream,
      learner_name: learner.full_name,
      skip_moderation_sync: true,
      edit_mode: true,
      edit_reason: "AA e2e round-trip test"
    };
  const saveResult = await examWorkflow.saveMarks(
    query,
    INSTITUTION_ID,
    saveBody,
    1,
    "SUPER_SYSTEM_DEVELOPER",
    { source: "aa-e2e-test" }
  );
  console.log("\n=== STEP 2: Save result ===");
  console.log({ elapsed_ms: Date.now() - tSave, saveResult });
  if (saveResult.error) throw new Error(saveResult.error);

  const dbRow = await query(
    `SELECT marks, special_code, updated_at FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? LIMIT 1`,
    [INSTITUTION_ID, BATCH_ID, learnerId, TEST_LA]
  );
  console.log("\n=== STEP 3: DB row after save ===");
  console.log(dbRow[0] || null);

  const reloaded = await fetchScopedMarks(query, {
    institutionId: INSTITUTION_ID,
    batchId: BATCH_ID,
    grade: GRADE,
    onlyWithMarks: true
  });
  const afterLearner = reloaded.learners.find((l) => l.learner_id === learnerId);
  const afterMark = afterLearner?.marks?.[TEST_LA];
  console.log("\n=== STEP 4: Reload via scoped API ===");
  console.log({ after_math: afterMark, match: String(afterMark) === String(TEST_MARK) || Number(afterMark) === TEST_MARK });

  const tGrade = Date.now();
  const graded = await runAutomaticGrading(query, {
    institutionId: INSTITUTION_ID,
    batchId: BATCH_ID,
    grade: GRADE
  });
  const gradedRow = graded.learners.find((l) => l.learner_id === learnerId);
  console.log("\n=== STEP 5: Automatic grading reflects learner ===");
  console.log({
    elapsed_ms: Date.now() - tGrade,
    learner_count: graded.learner_count,
    graded_mean: gradedRow?.mean,
    graded_overall: gradedRow?.overall,
    math_band: gradedRow?.by_la?.Mathematics
  });

  const ok =
    dbRow[0] &&
    Number(dbRow[0].marks) === TEST_MARK &&
    (Number(afterMark) === TEST_MARK || String(afterMark) === String(TEST_MARK)) &&
    gradedRow;
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
