#!/usr/bin/env node
"use strict";

/**
 * Ensure nominal roll registrations + full moderation rebuild from exam_marks_records.
 * Usage: node scripts/rebuild-batch-moderation-joel.js --batch 26-27-02-MT-ALL-001
 */

require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const cacheService = require("../src/services/cacheService");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
function arg(name) { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; }
const BATCH_NO = arg("--batch") || "26-27-02-MT-ALL-001";

async function invalidateCache(institutionId) {
  try {
    const meritSvc = require("../src/services/institutionMeritReportService");
    if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
      await meritSvc.invalidateInstitutionMeritReportCache(institutionId);
    }
  } catch (_) {
    await cacheService.delPrefix(`imis:merit-report:${institutionId}:`).catch(() => null);
  }
}

async function ensureRegistrations(institutionId, batchId) {
  const { standardizeGradeLabel } = require("../src/utils/gradeLabels");
  const rows = await query(
    `SELECT DISTINCT m.learner_id,
            COALESCE(l.full_name, l.form_name) AS full_name,
            l.admission_number,
            COALESCE(NULLIF(TRIM(l.grade), ''), l.form_name) AS grade,
            l.stream
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id=? AND m.batch_id=?
       AND (m.marks IS NOT NULL OR m.special_code IN ('X','Y'))`,
    [institutionId, batchId]
  ).catch(() => []);

  let added = 0;
  let reactivated = 0;
  for (const row of rows) {
    const lid = Number(row.learner_id);
    if (!lid) continue;
    const grade = standardizeGradeLabel(row.grade) || row.grade;
    const existing = await query(
      `SELECT id, status FROM exam_candidate_registrations
       WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
      [institutionId, batchId, lid]
    ).catch(() => []);
    if (existing[0]?.id) {
      const st = String(existing[0].status || "").toLowerCase();
      if (st === "registered" || st === "confirmed") continue;
      await query(
        `UPDATE exam_candidate_registrations
         SET status='registered', learner_name=?, grade=?, stream=?, updated_at=NOW()
         WHERE id=? AND institution_id=?`,
        [row.full_name, grade, row.stream, existing[0].id, institutionId]
      );
      reactivated += 1;
      continue;
    }
    await query(
      `INSERT INTO exam_candidate_registrations
       (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [institutionId, batchId, lid, row.full_name, row.admission_number, grade, row.stream, "registered", 1]
    ).catch(() => null);
    added += 1;
  }
  return { learners_with_marks: rows.length, added, reactivated };
}

async function modCount(institutionId, batchId) {
  const modRows = await query(
    `SELECT marks_json FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  if (!modRows[0]?.marks_json) return 0;
  let json = modRows[0].marks_json;
  if (typeof json === "string") { try { json = JSON.parse(json); } catch { return 0; } }
  return Array.isArray(json?.learners) ? json.learners.length : 0;
}

async function main() {
  console.log(`[IMIS] Rebuild moderation — ${BATCH_NO}`);

  const batchRows = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, BATCH_NO]
  );
  if (!batchRows.length) { console.error("[IMIS] Batch not found."); process.exit(1); }
  const batchId = Number(batchRows[0].id);

  console.log(`[IMIS] Moderation learners before: ${await modCount(JOEL_INST, batchId)}`);
  const reg = await ensureRegistrations(JOEL_INST, batchId);
  console.log(`[IMIS] Marks learners: ${reg.learners_with_marks} · roll +${reg.added} · reactivated ${reg.reactivated}`);

  const modResult = await wf.processModeration(query, JOEL_INST, batchId, {}, USER_ID);
  if (modResult?.error) {
    console.error("[IMIS] Moderation failed:", modResult.error);
    process.exit(1);
  }
  console.log(`[IMIS] processModeration: ${modResult.learner_count || 0} learners`);

  await wf.generateMeritList(query, JOEL_INST, batchId, USER_ID).catch((e) => console.warn(e?.message));
  await invalidateCache(JOEL_INST);
  console.log(`[IMIS] Moderation snapshot now: ${await modCount(JOEL_INST, batchId)} learners`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
