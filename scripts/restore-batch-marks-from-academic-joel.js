#!/usr/bin/env node
"use strict";

/**
 * Restore exam_marks_records + moderation for an ALL batch from academic_marks
 * when a full moderation rebuild left only one grade (e.g. Grade 6 import).
 *
 * 1. Copy academic_marks → exam_marks_records (gap-fill only, no overwrite of higher marks)
 * 2. processModeration incremental (merges with existing moderation snapshot)
 * 3. generateMeritList + cache invalidate
 *
 * Usage:
 *   node scripts/restore-batch-marks-from-academic-joel.js --batch 26-27-02-MT-ALL-001 --dry-run
 *   node scripts/restore-batch-marks-from-academic-joel.js --batch 26-27-02-MT-ALL-001
 */

require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const cacheService = require("../src/services/cacheService");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
function arg(name) { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; }
const BATCH_NO = arg("--batch") || "26-27-02-MT-ALL-001";
const DRY_RUN = process.argv.includes("--dry-run");

async function ensureReg(institutionId, batchId, learner) {
  const existing = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [institutionId, batchId, learner.id]
  ).catch(() => []);
  if (existing[0]?.id) return Number(existing[0].id);
  if (DRY_RUN) return 0;
  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [institutionId, batchId, learner.id, learner.full_name, learner.admission_number,
      learner.grade, learner.stream, "registered", 1]
  ).catch(() => null);
  return Number(res?.insertId || 0);
}

async function invalidateCache(institutionId) {
  try {
    const meritSvc = require("../src/services/institutionMeritReportService");
    if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
      await meritSvc.invalidateInstitutionMeritReportCache(institutionId);
      return;
    }
  } catch (_) { /* fall through */ }
  await cacheService.delPrefix(`imis:merit-report:${institutionId}:`).catch(() => null);
  await cacheService.delPrefix(`merit-report:${institutionId}:`).catch(() => null);
}

async function main() {
  console.log(`[IMIS] Restore batch marks from academic_marks — ${BATCH_NO} (${DRY_RUN ? "DRY-RUN" : "APPLY"})`);

  const batchRows = await query(
    `SELECT id, batch_number, grade, exam_session, term, academic_year, batch_json
     FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, BATCH_NO]
  );
  if (!batchRows.length) { console.error("[IMIS] Batch not found."); process.exit(1); }
  const batch = batchRows[0];
  const batchId = Number(batch.id);
  let bj = batch.batch_json;
  if (typeof bj === "string") { try { bj = JSON.parse(bj); } catch { bj = {}; } }
  const examType = batch.exam_session || bj?.exam_type || "Mid Term";
  const term = batch.term || bj?.term || "Term 2";
  const yearMatch = String(batch.academic_year || bj?.academic_year || "").match(/(\d{4})/);
  const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();

  const academicRows = await query(
    `SELECT a.learner_id, a.learner_name, a.grade, a.stream, a.subject, a.marks, a.percentage,
            l.full_name, l.admission_number
     FROM academic_marks a
     JOIN learners l ON l.id = a.learner_id AND l.institution_id = a.institution_id
     WHERE a.institution_id=? AND a.exam_type=? AND a.term=?
       AND (a.year=? OR a.year IS NULL)
       AND a.marks IS NOT NULL AND a.marks <> ''`,
    [JOEL_INST, examType, term, year]
  ).catch(() => []);

  console.log(`[IMIS] academic_marks rows to consider: ${academicRows.length} (${examType} · ${term} · ${year})`);
  if (!academicRows.length) {
    console.error("[IMIS] No academic_marks found — cannot restore.");
    process.exit(1);
  }

  const existingEmr = await query(
    `SELECT learner_id, learning_area, marks, special_code FROM exam_marks_records
     WHERE institution_id=? AND batch_id=?`,
    [JOEL_INST, batchId]
  ).catch(() => []);
  const emrKey = (lid, la) => `${lid}::${String(la || "").toLowerCase()}`;
  const emrMap = new Map();
  existingEmr.forEach((r) => {
    emrMap.set(emrKey(r.learner_id, r.learning_area), r);
  });

  const learnerMeta = new Map();
  let written = 0;
  let skipped = 0;

  for (const row of academicRows) {
    const lid = Number(row.learner_id);
    const la = String(row.subject || "").trim();
    if (!lid || !la) continue;
    const marks = Number(row.marks);
    if (Number.isNaN(marks)) continue;

    const key = emrKey(lid, la);
    const prev = emrMap.get(key);
    if (prev?.marks != null && prev.marks !== "" && !Number.isNaN(Number(prev.marks))) {
      skipped += 1;
      continue;
    }
    if (prev?.special_code === "X" || prev?.special_code === "Y") {
      skipped += 1;
      continue;
    }

    if (!learnerMeta.has(lid)) {
      learnerMeta.set(lid, {
        id: lid,
        full_name: row.full_name || row.learner_name,
        admission_number: row.admission_number,
        grade: row.grade,
        stream: row.stream
      });
    }

    if (!DRY_RUN) {
      const learner = learnerMeta.get(lid);
      const regId = await ensureReg(JOEL_INST, batchId, learner);
      await query(
        `INSERT INTO exam_marks_records
         (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
         VALUES (?,?,?,?,?,?,NULL,?,?,?)
         ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, status='entered', updated_at=NOW()`,
        [JOEL_INST, batchId, lid, regId, la, marks, USER_ID, "entered",
          JSON.stringify({ source: "restore-batch-marks-from-academic-joel", batch_number: BATCH_NO })]
      );
    }
    written += 1;
  }

  console.log(`[IMIS] exam_marks_records ${DRY_RUN ? "would write" : "written"}: ${written}  skipped (existing): ${skipped}`);

  if (DRY_RUN) {
    console.log("[IMIS] DRY-RUN complete — re-run without --dry-run to apply.");
    process.exit(0);
  }

  console.log("[IMIS] Incremental moderation merge (preserves existing snapshot learners)…");
  const modResult = await wf.processModeration(query, JOEL_INST, batchId, { incremental: true }, USER_ID);
  console.log(`[IMIS] Moderation: ${modResult.learner_count || 0} learners (added ${modResult.added_count || 0}, updated ${modResult.updated_count || 0})`);

  console.log("[IMIS] Regenerating merit list…");
  await wf.generateMeritList(query, JOEL_INST, batchId, USER_ID);
  await invalidateCache(JOEL_INST);

  const emrAfter = await query(
    `SELECT DISTINCT l.grade, COUNT(DISTINCT m.learner_id) c
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id
     WHERE m.institution_id=? AND m.batch_id=?
       AND (m.marks IS NOT NULL OR m.special_code IN ('X','Y'))
     GROUP BY l.grade ORDER BY l.grade`,
    [JOEL_INST, batchId]
  ).catch(() => []);
  console.log("\n[IMIS] exam_marks_records by grade after restore:");
  emrAfter.forEach((r) => console.log(`   ${r.grade}: ${r.c}`));

  console.log("\n[IMIS] DONE. Hard-refresh merit list (Ctrl+Shift+R).");
  process.exit(0);
}

main().catch((err) => { console.error("[IMIS] Restore failed:", err.message || err); process.exit(1); });
