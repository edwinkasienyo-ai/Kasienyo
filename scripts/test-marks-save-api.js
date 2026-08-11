#!/usr/bin/env node
"use strict";
/**
 * Smoke-test marks entry service paths (no HTTP auth required).
 * Usage: node scripts/test-marks-save-api.js [--institution=3] [--batch=56]
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const marksEntrySuspension = require("../src/services/marksEntrySuspensionService");

function arg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=")[1] : fallback;
}

(async () => {
  const institutionId = Number(arg("institution", process.env.JOEL_OMINO_INSTITUTION_ID || 3));
  const batchId = Number(arg("batch", 56));
  const t0 = Date.now();
  const roll = await wf.listNominalRoll(query, institutionId, batchId, { fresh: 1 });
  const learner = (roll || []).find((r) => Number(r.learner_id || r.id) > 0);
  if (!learner) {
    console.error("FAIL no learners on nominal roll");
    process.exit(1);
  }
  const learnerId = Number(learner.learner_id || learner.id);
  const grade = String(learner.grade || learner.form_name || "Grade 7");
  const stream = String(learner.stream || "A");
  const actorRows = await query(
    `SELECT id, username, role, marks_entry_suspended FROM users
     WHERE institution_id=? AND is_active=1
     AND role IN ('HEAD_OF_INSTITUTION','ADMIN','TEACHER')
     ORDER BY FIELD(role,'HEAD_OF_INSTITUTION','ADMIN','TEACHER')
     LIMIT 1`,
    [institutionId]
  );
  const actor = actorRows[0] || {};
  const actorId = Number(actor.id || 0);
  const actorRole = String(actor.role || "HEAD_OF_INSTITUTION");
  const suspended = actorId
    ? await marksEntrySuspension.isMarksEntrySuspended(query, actorId, institutionId)
    : false;
  const laRows = await query(
    `SELECT learning_area FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  const learningArea = laRows[0]?.learning_area || "Mathematics";
  const saveResult = await wf.saveMarks(
    query,
    institutionId,
    {
      batch_id: batchId,
      learner_id: learnerId,
      grade,
      stream,
      learning_area: learningArea,
      marks: 42,
      special_code: null,
      skip_moderation_sync: true,
      metadata: { smoke_test: true, at: new Date().toISOString() }
    },
    actorId || 1,
    actorRole,
    {
      userId: actorId || 1,
      userRole: actorRole,
      idempotencyKey: `smoke-${Date.now()}`
    }
  );
  console.log(JSON.stringify({
    ok: !saveResult?.error,
    institutionId,
    batchId,
    learnerId,
    learningArea,
    actorId,
    actorRole,
    actor_suspended: suspended,
    nominal_roll_count: roll.length,
    save_message: saveResult?.message || null,
    save_error: saveResult?.error || null,
    marks_entry_suspended: Boolean(saveResult?.marks_entry_suspended),
    elapsed_ms: Date.now() - t0
  }, null, 2));
  process.exit(saveResult?.error ? 1 : 0);
})().catch((e) => {
  console.error("FAIL", e.message || e);
  process.exit(1);
});
