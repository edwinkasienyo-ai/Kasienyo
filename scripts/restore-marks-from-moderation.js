#!/usr/bin/env node
"use strict";
/**
 * Restore exam_marks_records + registrations from moderation JSON (exam entry empty but moderation has data).
 * Usage: node scripts/restore-marks-from-moderation.js --batch 26-27-02-MT-ALL-001
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const { standardizeGradeLabel } = require("../src/utils/gradeLabels");
const cacheService = require("../src/services/cacheService");

const INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH_NO = (() => {
  const i = process.argv.indexOf("--batch");
  return i >= 0 ? process.argv[i + 1] : "26-27-02-MT-ALL-001";
})();

async function ensureReg(institutionId, batchId, learner) {
  const lid = Number(learner.learner_id || learner.id);
  const grade = standardizeGradeLabel(learner.grade) || learner.grade;
  const existing = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [institutionId, batchId, lid]
  );
  if (existing[0]?.id) {
    await query(
      `UPDATE exam_candidate_registrations SET status='registered', grade=?, stream=?, learner_name=?, updated_at=NOW() WHERE id=?`,
      [grade, learner.stream, learner.learner_name, existing[0].id]
    );
    return existing[0].id;
  }
  const bySession = await query(
    `SELECT id FROM exam_candidate_registrations
     WHERE institution_id=? AND learner_id=? AND session_id=1 LIMIT 1`,
    [institutionId, lid]
  );
  if (bySession[0]?.id) return bySession[0].id;
  const ins = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,1)`,
    [institutionId, batchId, lid, learner.learner_name, learner.admission_number || "", grade, learner.stream || "", "registered"]
  );
  return ins.insertId;
}

async function upsertMark(institutionId, batchId, learnerId, la, val, code) {
  const existing = await query(
    `SELECT id FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? LIMIT 1`,
    [institutionId, batchId, learnerId, la]
  );
  if (existing[0]?.id) {
    await query(
      `UPDATE exam_marks_records SET marks=?, special_code=?, status='entered', updated_at=NOW() WHERE id=?`,
      [code ? null : val, code || null, existing[0].id]
    );
    return;
  }
  await query(
    `INSERT INTO exam_marks_records (institution_id, batch_id, learner_id, learning_area, marks, special_code, status)
     VALUES (?,?,?,?,?,?, 'entered')`,
    [institutionId, batchId, learnerId, la, code ? null : val, code || null]
  );
}

async function main() {
  const [batch] = await query(
    "SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1",
    [INST, BATCH_NO]
  );
  if (!batch?.id) {
    console.error("[restore-mod] Batch not found:", BATCH_NO);
    process.exit(1);
  }
  const batchId = batch.id;
  const modRows = await wf.listModeration(query, INST, batchId, { skipCache: true });
  const mod = modRows[0];
  let json = mod?.marks_json;
  if (typeof json === "string") {
    try { json = JSON.parse(json); } catch { json = null; }
  }
  const learners = json?.learners || [];
  if (!learners.length) {
    console.error("[restore-mod] No learners in moderation for", BATCH_NO);
    process.exit(1);
  }
  let marksWritten = 0;
  let regs = 0;
  for (const l of learners) {
    const lid = Number(l.learner_id || l.id);
    if (!lid) continue;
    await ensureReg(INST, batchId, l);
    regs += 1;
    const subjects = l.subjects || l.marks || {};
    for (const [la, sub] of Object.entries(subjects)) {
      if (!la) continue;
      const code = String(sub?.special_code || sub?.display || "").toUpperCase();
      if (code === "X" || code === "Y") {
        await upsertMark(INST, batchId, lid, la, null, code);
        marksWritten += 1;
        continue;
      }
      const n = Number(sub?.marks ?? sub);
      if (Number.isFinite(n)) {
        await upsertMark(INST, batchId, lid, la, n, null);
        marksWritten += 1;
      }
    }
  }
  await cacheService.delPrefix("exam_moderation").catch(() => null);
  console.log("[restore-mod] Batch", BATCH_NO, "learners", learners.length, "registrations synced", regs, "mark cells", marksWritten);
  process.exit(0);
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
