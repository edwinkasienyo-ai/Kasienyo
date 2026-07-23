#!/usr/bin/env node
"use strict";
/**
 * Tier 1.8 — smoke test double-entry gate (requires DB + nominal roll).
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const wfSvc = require("../src/services/examWorkflowPipelineService");

const INSTITUTION_ARG = Number(process.argv[2] || process.env.JOEL_OMINO_INSTITUTION_ID || 0);
const TEST_LA = "Social Studies";

async function resolveInstitutionId() {
  if (INSTITUTION_ARG) return INSTITUTION_ARG;
  const rows = await query(
    `SELECT institution_id, COUNT(*) AS c FROM exam_candidate_registrations
     GROUP BY institution_id ORDER BY c DESC LIMIT 1`
  ).catch(() => []);
  return Number(rows[0]?.institution_id || 0);
}

async function pickLearnerAndBatch(institutionId) {
  const learnerRows = await query(
    `SELECT batch_id, learner_id, grade, stream FROM exam_candidate_registrations
     WHERE institution_id=? ORDER BY id DESC LIMIT 40`,
    [institutionId]
  ).catch(() => []);
  if (!learnerRows.length) return null;
  for (const row of learnerRows) {
    const batchId = Number(row.batch_id);
    const existing = await query(
      `SELECT id FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? LIMIT 1`,
      [institutionId, batchId, row.learner_id, TEST_LA]
    );
    if (!existing.length) {
      return {
        batchId,
        learnerId: row.learner_id,
        grade: row.grade || "Grade 7",
        stream: row.stream || "A"
      };
    }
  }
  const row = learnerRows[0];
  return {
    batchId: Number(row.batch_id),
    learnerId: row.learner_id,
    grade: row.grade || "Grade 7",
    stream: row.stream || "A",
    hasExisting: true
  };
}

async function main() {
  const institutionId = await resolveInstitutionId();
  if (!institutionId) {
    console.error("No institution with exam_candidate_registrations found");
    process.exit(1);
  }
  const scope = await pickLearnerAndBatch(institutionId);
  if (!scope?.batchId || !scope.learnerId) {
    console.error("No batch/learner on nominal roll");
    process.exit(1);
  }
  const body = {
    batch_id: scope.batchId,
    learner_id: scope.learnerId,
    learning_area: TEST_LA,
    grade: scope.grade,
    stream: scope.stream,
    marks: 55,
    skip_moderation_sync: true
  };

  if (scope.hasExisting) {
    await wfSvc.saveMarks(query, institutionId, {
      ...body,
      marks: 50,
      edit_mode: true,
      edit_reason: "Tier 1.8 reset",
      skip_moderation_sync: true
    }, 999002, "PRINCIPAL", {});
  }

  const first = await wfSvc.saveMarks(query, institutionId, body, 999002, "PRINCIPAL", {});
  const second = await wfSvc.saveMarks(query, institutionId, body, 999001, "TEACHER", {});
  const adminSecond = await wfSvc.saveMarks(query, institutionId, body, 999002, "PRINCIPAL", {});
  const adminEdit = await wfSvc.saveMarks(query, institutionId, {
    ...body,
    marks: 60,
    edit_mode: true,
    edit_reason: "Tier 1.8 test edit",
    skip_moderation_sync: true
  }, 999002, "PRINCIPAL", {});

  const result = {
    institution_id: institutionId,
    batch_id: scope.batchId,
    learner_id: scope.learnerId,
    first_ok: !first.error,
    first_error: first.error || null,
    teacher_blocked: Boolean(
      second.blocked_double_entry
      || second.status === 409
      || (second.error && !second.use_edit)
    ),
    admin_redirect: Boolean(adminSecond.use_edit),
    admin_edit_ok: !adminEdit.error && adminEdit.marks === 60
  };
  console.log(JSON.stringify(result, null, 2));

  const pass = result.first_ok
    && result.teacher_blocked
    && result.admin_redirect
    && result.admin_edit_ok;
  process.exit(pass ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
