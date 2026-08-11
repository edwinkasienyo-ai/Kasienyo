#!/usr/bin/env node
"use strict";
/**
 * Register all Wanyama learners (G7–G9) on End Term SEL batch and rebuild moderation/merit.
 * G7/G8 appear with blank marks for re-entry; G9 keeps imported marks.
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

const WANYAMA_CODE = "043/CS/001";
const BATCH_NUMBER = "26-27-02-ET-SEL-001";
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

(async () => {
  const instRows = await query(
    `SELECT id FROM institutions WHERE institution_code=? LIMIT 1`,
    [WANYAMA_CODE]
  );
  const institutionId = Number(instRows[0]?.id || 0);
  if (!institutionId) throw new Error("Wanyama institution not found");

  const batchRows = await query(
    `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [institutionId, BATCH_NUMBER]
  );
  const batchId = Number(batchRows[0]?.id || 0);
  if (!batchId) throw new Error(`Batch ${BATCH_NUMBER} not found`);

  const learners = await query(
    `SELECT id, full_name, admission_number, grade, stream
     FROM learners WHERE institution_id=? AND COALESCE(status,'active')='active'
     ORDER BY grade, full_name`,
    [institutionId]
  );

  const byGrade = {};
  learners.forEach((l) => {
    const g = l.grade || "Unknown";
    byGrade[g] = (byGrade[g] || 0) + 1;
  });

  const payload = learners.map((l) => ({
    learner_id: l.id,
    learner_name: l.full_name,
    admission_number: l.admission_number,
    grade: l.grade,
    stream: l.stream || null
  }));

  const reg = await wf.registerLearners(
    query,
    institutionId,
    { batch_id: batchId, learners: payload, mode: "batch" },
    USER_ID
  );
  if (reg.error) throw new Error(reg.error);

  const moderation = await wf.processModeration(
    query,
    institutionId,
    batchId,
    { incremental: false },
    USER_ID
  );
  const merit = await wf.generateMeritList(query, institutionId, batchId, USER_ID);

  const counts = await query(
    `SELECT
       (SELECT COUNT(*) FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=?) AS on_roll,
       (SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=? AND batch_id=?) AS mark_records,
       (SELECT COUNT(*) FROM exam_merit_lists WHERE institution_id=? AND batch_id=?) AS merit_lists,
       (SELECT COUNT(DISTINCT learner_id) FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND marks IS NOT NULL) AS learners_with_marks`,
    [institutionId, batchId, institutionId, batchId, institutionId, batchId, institutionId, batchId]
  );

  process.stdout.write(JSON.stringify({
    institution_id: institutionId,
    batch_id: batchId,
    batch_number: BATCH_NUMBER,
    learners_in_register: learners.length,
    learners_by_grade: byGrade,
    registered_count: reg.registered_count,
    verified_on_roll: reg.verified_on_roll_count,
    moderation_status: moderation?.status || null,
    moderation_learners: moderation?.marks_json?.learners?.length || 0,
    merit_generated: Boolean(merit),
    counts: counts[0]
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
