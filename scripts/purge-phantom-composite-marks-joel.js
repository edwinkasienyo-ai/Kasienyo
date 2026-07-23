#!/usr/bin/env node
"use strict";

/**
 * Joel Omino — remove phantom mirrored PP1/GRM/LUG rows (same mark as PP2/COMP/INS).
 * Targets Grade 1–9 composite parts (English, Kiswahili, Literacy, Kusoma, etc.).
 *
 * Usage:
 *   node scripts/purge-phantom-composite-marks-joel.js
 *   node scripts/purge-phantom-composite-marks-joel.js --institution 3
 *   node scripts/purge-phantom-composite-marks-joel.js --grades "Grade 8,Grade 9"
 *   node scripts/purge-phantom-composite-marks-joel.js --dry-run
 */

require("dotenv").config();
const { query } = require("../src/config/db");
const {
  partitionPhantomCompositePartMarks
} = require("../src/services/joelOminoLearningAreaGroups");
const cacheService = require("../src/services/cacheService");

const DRY_RUN = process.argv.includes("--dry-run");

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const INSTITUTION_ID = Number(arg("--institution", process.env.JOEL_OMINO_INSTITUTION_ID || 3));
const BATCH_NUMBER = String(arg("--batch", arg("--batch-number", ""))).trim();
const GRADES = String(arg("--grades", "Grade 1,Grade 2,Grade 3,Grade 4,Grade 5,Grade 6,Grade 7,Grade 8,Grade 9"))
  .split(",")
  .map((g) => g.trim())
  .filter(Boolean);

async function learnerGradesForBatch(batchId) {
  const rows = await query(
    `SELECT learner_id, grade FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND learner_id IS NOT NULL`,
    [INSTITUTION_ID, batchId]
  ).catch(() => []);
  const map = new Map();
  rows.forEach((r) => {
    const lid = Number(r.learner_id);
    if (lid && r.grade) map.set(lid, r.grade);
  });
  return map;
}

async function purgeBatch(batchId, batchNumber) {
  const marksRows = await query(
    `SELECT id, learner_id, learning_area, marks, special_code, updated_at
     FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [INSTITUTION_ID, batchId]
  ).catch(() => []);
  if (!marksRows.length) return { batchId, batchNumber, deleted: 0, purge: [] };

  const learnerGrades = await learnerGradesForBatch(batchId);
  let totalDeleted = 0;
  const allPurge = [];

  for (const grade of GRADES) {
    const { purge } = partitionPhantomCompositePartMarks(marksRows, grade, { learnerGrades });
    for (const row of purge) {
      const la = String(row.learning_area || "").trim();
      const lid = Number(row.learner_id);
      if (!la || !lid) continue;
      const key = `${lid}::${la}`;
      if (allPurge.some((p) => `${p.learner_id}::${p.learning_area}` === key)) continue;
      allPurge.push(row);
      if (DRY_RUN) continue;
      try {
        const res = await query(
          `DELETE FROM exam_marks_records
           WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?`,
          [INSTITUTION_ID, batchId, lid, la]
        );
        totalDeleted += Number(res?.affectedRows ?? res?.changedRows ?? 1);
      } catch (_) { /* continue */ }
    }
  }

  if (!DRY_RUN && totalDeleted > 0) {
    try { cacheService.invalidateMeritReportCache?.(INSTITUTION_ID); } catch (_) { /* optional */ }
  }

  return { batchId, batchNumber, deleted: totalDeleted, purge: allPurge };
}

async function main() {
  console.log(`[IMIS] Phantom composite purge — institution ${INSTITUTION_ID}, grades: ${GRADES.join(", ")}${DRY_RUN ? " (dry-run)" : ""}`);

  const batches = await query(
    BATCH_NUMBER
      ? `SELECT DISTINCT b.id, b.batch_number
         FROM exam_batch_numbers b
         WHERE b.institution_id=? AND b.batch_number=?
         ORDER BY b.id DESC`
      : `SELECT DISTINCT b.id, b.batch_number
         FROM exam_batch_numbers b
         INNER JOIN exam_marks_records m ON m.batch_id=b.id AND m.institution_id=b.institution_id
         WHERE b.institution_id=?
         ORDER BY b.id DESC`,
    BATCH_NUMBER ? [INSTITUTION_ID, BATCH_NUMBER] : [INSTITUTION_ID]
  ).catch(() => []);

  let grandDeleted = 0;
  const summary = [];

  for (const batch of batches) {
    const result = await purgeBatch(Number(batch.id), batch.batch_number);
    if (result.purge.length) {
      summary.push({
        batch: result.batchNumber,
        batch_id: result.batchId,
        phantom_rows: result.purge.length,
        deleted: result.deleted,
        samples: result.purge.slice(0, 5).map((p) => ({
          learner_id: p.learner_id,
          learning_area: p.learning_area,
          marks: p.marks
        }))
      });
      grandDeleted += result.deleted;
    }
  }

  console.log(JSON.stringify({ institution_id: INSTITUTION_ID, batches_scanned: batches.length, batches_with_phantoms: summary.length, rows_deleted: grandDeleted, details: summary }, null, 2));
  console.log(`[IMIS] Done — ${grandDeleted} phantom row(s) ${DRY_RUN ? "would be " : ""}removed.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Purge failed:", err.message || err);
  process.exit(1);
});
