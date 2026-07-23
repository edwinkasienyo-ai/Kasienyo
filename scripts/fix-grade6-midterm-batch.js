#!/usr/bin/env node
"use strict";

/**
 * Repair Grade 6 + full moderation sync for Mid Term batch.
 * - Ensures nominal roll for every learner with marks
 * - Normalizes grade labels to "Grade N"
 * - Re-imports G6 marks from JSON if none exist in batch
 * - Full moderation rebuild (all grades with marks + registration)
 * - Regenerates merit list
 *
 * Usage: node scripts/fix-grade6-midterm-batch.js --batch 26-27-02-MT-ALL-001
 */

require("dotenv").config();
const { execSync } = require("child_process");
const path = require("path");
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const { standardizeGradeLabel, gradesEquivalent } = require("../src/utils/gradeLabels");
const cacheService = require("../src/services/cacheService");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const BATCH_NO = (() => {
  const i = process.argv.indexOf("--batch");
  return i >= 0 ? process.argv[i + 1] : "26-27-02-MT-ALL-001";
})();

async function invalidateCache(institutionId, batchId) {
  try {
    const meritSvc = require("../src/services/institutionMeritReportService");
    if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
      await meritSvc.invalidateInstitutionMeritReportCache(institutionId);
    }
  } catch (_) {
    await cacheService.delPrefix("imis:merit-report").catch(() => null);
  }
  await cacheService.delPrefix("exam_moderation").catch(() => null);
  if (batchId) {
    await cacheService.del("exam_moderation", { institutionId, batchId }).catch(() => null);
  }
  await cacheService.del("exam_moderation", { institutionId, batchId: "all" }).catch(() => null);
}

async function countG6MarksSimple(institutionId, batchId) {
  const rows = await query(
    `SELECT COUNT(DISTINCT m.learner_id) AS c
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id=? AND m.batch_id=?
       AND (m.marks IS NOT NULL OR m.special_code IN ('X','Y'))
       AND (
         LOWER(TRIM(COALESCE(l.grade, l.form_name, ''))) LIKE '%grade%6%'
         OR TRIM(COALESCE(l.grade, l.form_name, '')) IN ('6', 'Grade 6', 'GRADE 6')
       )`,
    [institutionId, batchId]
  ).catch(() => [{ c: 0 }]);
  return Number(rows[0]?.c || 0);
}

async function gradeBreakdown(institutionId, batchId, source) {
  if (source === "marks") {
    return query(
      `SELECT COALESCE(NULLIF(TRIM(c.grade), ''), NULLIF(TRIM(l.grade), ''), l.form_name) AS grade,
              COUNT(DISTINCT m.learner_id) AS learners
       FROM exam_marks_records m
       JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       LEFT JOIN exam_candidate_registrations c
         ON c.institution_id = m.institution_id AND c.batch_id = m.batch_id AND c.learner_id = m.learner_id
       WHERE m.institution_id=? AND m.batch_id=?
         AND (m.marks IS NOT NULL OR m.special_code IN ('X','Y'))
       GROUP BY grade ORDER BY grade`,
      [institutionId, batchId]
    ).catch(() => []);
  }
  const modRows = await wf.listModeration(query, institutionId, batchId, { skipCache: true });
  const mod = modRows.find((m) => m.marks_json?.learners?.length) || modRows[0];
  if (!mod?.marks_json) return [];
  let json = mod.marks_json;
  if (typeof json === "string") {
    try { json = JSON.parse(json); } catch { return []; }
  }
  const counts = {};
  (json.learners || []).forEach((l) => {
    const g = standardizeGradeLabel(l.grade) || l.grade || "?";
    counts[g] = (counts[g] || 0) + 1;
  });
  return Object.entries(counts).map(([grade, learners]) => ({ grade, learners }));
}

async function ensureRegistrations(institutionId, batchId) {
  const rows = await query(
    `SELECT DISTINCT m.learner_id,
            COALESCE(c.learner_name, l.full_name) AS full_name,
            l.admission_number,
            COALESCE(NULLIF(TRIM(c.grade), ''), NULLIF(TRIM(l.grade), ''), l.form_name) AS grade,
            l.stream
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     LEFT JOIN exam_candidate_registrations c
       ON c.institution_id = m.institution_id AND c.batch_id = m.batch_id AND c.learner_id = m.learner_id
     WHERE m.institution_id=? AND m.batch_id=?
       AND (m.marks IS NOT NULL OR m.special_code IN ('X','Y'))`,
    [institutionId, batchId]
  ).catch(() => []);

  let added = 0;
  let reactivated = 0;
  let normalized = 0;

  for (const row of rows) {
    const lid = Number(row.learner_id);
    if (!lid) continue;
    const grade = standardizeGradeLabel(row.grade) || row.grade;
    const existing = await query(
      `SELECT id, status, grade FROM exam_candidate_registrations
       WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
      [institutionId, batchId, lid]
    ).catch(() => []);

    if (existing[0]?.id) {
      const st = String(existing[0].status || "").toLowerCase();
      const needsGrade = grade && !gradesEquivalent(existing[0].grade, grade);
      if (st === "registered" || st === "confirmed" || st === "active") {
        if (needsGrade) {
          await query(
            `UPDATE exam_candidate_registrations SET grade=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
            [grade, existing[0].id, institutionId]
          );
          normalized += 1;
        }
        continue;
      }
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
  return { learners_with_marks: rows.length, added, reactivated, normalized };
}

async function modG6Count(institutionId, batchId) {
  const modRows = await wf.listModeration(query, institutionId, batchId, { skipCache: true });
  const mod = modRows.find((m) => m.marks_json?.learners?.length) || modRows[0];
  if (!mod?.marks_json) return 0;
  let json = mod.marks_json;
  if (typeof json === "string") {
    try { json = JSON.parse(json); } catch { return 0; }
  }
  return (json.learners || []).filter((l) => gradesEquivalent(l.grade, "Grade 6")).length;
}

function runG6ImportIfNeeded() {
  const importScript = path.join(__dirname, "import-grade6-endterm-joel.js");
  const dataFile = path.join(__dirname, "data", "grade6-endterm-marks.json");
  try {
    require("fs").accessSync(dataFile);
    require("fs").accessSync(importScript);
  } catch {
    console.warn("[IMIS] G6 import data/script missing — skip import");
    return false;
  }
  console.log("[IMIS] No Grade 6 marks in batch — running import-grade6-endterm-joel.js ...");
  execSync(`node "${importScript}"`, { stdio: "inherit", cwd: path.join(__dirname, "..") });
  return true;
}

async function main() {
  console.log(`[IMIS] Production repair — batch ${BATCH_NO}, institution #${JOEL_INST}`);

  const batchRows = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, BATCH_NO]
  );
  if (!batchRows.length) {
    console.error("[IMIS] Batch not found.");
    process.exit(1);
  }
  const batchId = Number(batchRows[0].id);

  let g6Marks = await countG6MarksSimple(JOEL_INST, batchId);
  console.log(`[IMIS] Grade 6 mark learners in batch: ${g6Marks}`);

  const beforeMarks = await gradeBreakdown(JOEL_INST, batchId, "marks");
  const beforeMod = await gradeBreakdown(JOEL_INST, batchId, "mod");
  console.log("[IMIS] Marks by grade:", beforeMarks.map((r) => `${r.grade}:${r.learners}`).join(", ") || "none");
  console.log("[IMIS] Moderation by grade:", beforeMod.map((r) => `${r.grade}:${r.learners}`).join(", ") || "none");

  if (g6Marks < 10) {
    runG6ImportIfNeeded();
    g6Marks = await countG6MarksSimple(JOEL_INST, batchId);
    console.log(`[IMIS] After import — Grade 6 mark learners: ${g6Marks}`);
  }

  const reg = await ensureRegistrations(JOEL_INST, batchId);
  console.log(`[IMIS] Roll: ${reg.learners_with_marks} mark learners · +${reg.added} · reactivated ${reg.reactivated} · grade fixes ${reg.normalized}`);

  console.log("[IMIS] Full moderation rebuild from all registered marks...");
  const modResult = await wf.processModeration(query, JOEL_INST, batchId, {}, USER_ID);
  if (modResult?.error) {
    console.error("[IMIS] Moderation failed:", modResult.error);
    process.exit(1);
  }
  console.log(`[IMIS] Moderation: ${modResult.learner_count || 0} learners`);

  console.log("[IMIS] Regenerating merit list...");
  const meritResult = await wf.generateMeritList(query, JOEL_INST, batchId, USER_ID).catch((e) => {
    console.warn("[IMIS] Merit:", e?.message);
    return null;
  });
  if (meritResult?.error) console.warn("[IMIS] Merit error:", meritResult.error);
  await invalidateCache(JOEL_INST, batchId);

  const afterMod = await gradeBreakdown(JOEL_INST, batchId, "mod");
  const g6Mod = await modG6Count(JOEL_INST, batchId);
  console.log("[IMIS] Moderation after:", afterMod.map((r) => `${r.grade}:${r.learners}`).join(", ") || "none");
  console.log(`[IMIS] Grade 6 in moderation: ${g6Mod} learners`);

  if (g6Mod < 1) {
    console.error("[IMIS] FAILED — Grade 6 still missing from moderation.");
    process.exit(1);
  }
  console.log("[IMIS] SUCCESS — Grade 6 restored.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
