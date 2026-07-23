#!/usr/bin/env node
"use strict";

/**
 * Joel Omino — remove legacy blocked PP1/GRM/Grammar rows for English (and Kiswahili) composites.
 * Targets learners entered before the PP2-only save fix: PP1 mirrors PP2 and stays locked.
 *
 * Usage:
 *   node scripts/fix-joel-legacy-english-pp1-blocked.js --dry-run
 *   node scripts/fix-joel-legacy-english-pp1-blocked.js --apply
 *   node scripts/fix-joel-legacy-english-pp1-blocked.js --apply --institution 3
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const {
  partitionPhantomCompositePartMarks,
  getColumnGroups,
  areSameCompositePartLa
} = require("../src/services/joelOminoLearningAreaGroups");
const cacheService = require("../src/services/cacheService");

const APPLY = process.argv.includes("--apply");
const DRY_RUN = !APPLY;

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const INSTITUTION_ID = Number(arg("--institution", "3"));
const GRADES = String(arg("--grades", "Grade 7,Grade 8,Grade 9"))
  .split(",")
  .map((g) => g.trim())
  .filter(Boolean);
const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const LOG = path.join(__dirname, `../logs/joel-legacy-english-pp1-${ts}.json`);

async function learnerGradesForInstitution(institutionId) {
  const rows = await query(
    `SELECT learner_id, batch_id, grade FROM exam_candidate_registrations
     WHERE institution_id=? AND learner_id IS NOT NULL
       AND LOWER(TRIM(COALESCE(status,''))) IN ('registered','active','confirmed')`,
    [institutionId]
  ).catch(() => []);
  const map = new Map();
  rows.forEach((r) => {
    const lid = Number(r.learner_id);
    const bid = Number(r.batch_id);
    if (lid && r.grade) map.set(`${lid}|${bid}`, r.grade);
  });
  return map;
}

function englishRelatedLa(la) {
  const s = String(la || "").trim();
  return /english|grm|comp|grammar|composition|literature|\bpp\s*1|\bpp\s*2/i.test(s);
}

function kiswahiliRelatedLa(la) {
  const s = String(la || "").trim();
  return /kiswahili|lug|ins|lugha|insha|jumla|\bpp\s*1|\bpp\s*2/i.test(s);
}

/** Direct SQL — GRM/LUG rows that equal sibling COMP/INS (legacy PP1 mirror bug). */
async function findSqlMirroredEarlierParts(institutionId) {
  return query(
    `SELECT m1.id, m1.batch_id, b.batch_number, m1.learner_id, m1.learning_area, m1.marks, 'english' AS mirror_kind
     FROM exam_marks_records m1
     INNER JOIN exam_marks_records m2
       ON m1.institution_id=m2.institution_id AND m1.batch_id=m2.batch_id AND m1.learner_id=m2.learner_id
     INNER JOIN exam_batch_numbers b ON b.id=m1.batch_id AND b.institution_id=m1.institution_id
     WHERE m1.institution_id=?
       AND m1.learning_area IN ('English Grammar','GRM')
       AND m2.learning_area IN ('English Composition','COMP')
       AND m1.marks IS NOT NULL AND m2.marks IS NOT NULL
       AND ABS(CAST(m1.marks AS DECIMAL(12,2)) - CAST(m2.marks AS DECIMAL(12,2))) < 0.05
     UNION ALL
     SELECT m1.id, m1.batch_id, b.batch_number, m1.learner_id, m1.learning_area, m1.marks, 'kiswahili' AS mirror_kind
     FROM exam_marks_records m1
     INNER JOIN exam_marks_records m2
       ON m1.institution_id=m2.institution_id AND m1.batch_id=m2.batch_id AND m1.learner_id=m2.learner_id
     INNER JOIN exam_batch_numbers b ON b.id=m1.batch_id AND b.institution_id=m1.institution_id
     WHERE m1.institution_id=?
       AND m1.learning_area IN ('Kiswahili Lugha','LUG')
       AND m2.learning_area IN ('Kiswahili Insha','INS')
       AND m1.marks IS NOT NULL AND m2.marks IS NOT NULL
       AND ABS(CAST(m1.marks AS DECIMAL(12,2)) - CAST(m2.marks AS DECIMAL(12,2))) < 0.05`,
    [institutionId, institutionId]
  ).catch(() => []);
}

async function main() {
  console.log(`[IMIS] Joel legacy English PP1 unblock — institution ${INSTITUTION_ID}${DRY_RUN ? " (dry-run)" : " (apply)"}`);

  const learnerGrades = await learnerGradesForInstitution(INSTITUTION_ID);
  const batches = await query(
    `SELECT DISTINCT b.id, b.batch_number
     FROM exam_batch_numbers b
     INNER JOIN exam_marks_records m ON m.batch_id=b.id AND m.institution_id=b.institution_id
     WHERE b.institution_id=?
     ORDER BY b.id DESC`,
    [INSTITUTION_ID]
  ).catch(() => []);

  const audit = [];
  let deleted = 0;

  for (const batch of batches) {
    const batchId = Number(batch.id);
    const marksRows = await query(
      `SELECT id, learner_id, learning_area, marks, special_code, updated_at, entered_by
       FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
      [INSTITUTION_ID, batchId]
    ).catch(() => []);

    const englishRows = marksRows.filter((m) => englishRelatedLa(m.learning_area));
    if (!englishRows.length) continue;

    const gradeLearnerMap = new Map();
    englishRows.forEach((m) => {
      const lid = Number(m.learner_id);
      gradeLearnerMap.set(lid, learnerGrades.get(`${lid}|${batchId}`) || "Grade 9");
    });

    const allPurge = [];
    const lg = new Map();
    marksRows.forEach((m) => {
      const lid = Number(m.learner_id);
      if (!lid) return;
      lg.set(lid, gradeLearnerMap.get(lid) || "Grade 9");
    });
    const fallbackGrade = GRADES[0] || "Grade 9";
    const { purge } = partitionPhantomCompositePartMarks(marksRows, fallbackGrade, { learnerGrades: lg });
    purge.forEach((row) => {
      if (!englishRelatedLa(row.learning_area) && !kiswahiliRelatedLa(row.learning_area)) return;
      const key = `${batchId}::${row.learner_id}::${row.learning_area}`;
      if (allPurge.some((p) => `${batchId}::${p.learner_id}::${p.learning_area}` === key)) return;
      allPurge.push({ ...row, batch_id: batchId, batch_number: batch.batch_number });
    });

    for (const row of allPurge) {
      const la = String(row.learning_area || "").trim();
      const lid = Number(row.learner_id);
      audit.push({
        institution_id: INSTITUTION_ID,
        batch_id: batchId,
        batch_number: batch.batch_number,
        learner_id: lid,
        learning_area: la,
        marks: row.marks,
        action: "delete_phantom_pp1"
      });
      if (DRY_RUN) continue;
      try {
        const res = await query(
          `DELETE FROM exam_marks_records
           WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?`,
          [INSTITUTION_ID, batchId, lid, la]
        );
        deleted += Number(res?.affectedRows ?? res?.changedRows ?? 1);
      } catch (_) { /* continue */ }
    }
  }

  const sqlMirrors = await findSqlMirroredEarlierParts(INSTITUTION_ID);
  const seenSql = new Set(audit.map((a) => `${a.batch_id}::${a.learner_id}::${a.learning_area}`));
  for (const row of sqlMirrors) {
    const batchId = Number(row.batch_id);
    const lid = Number(row.learner_id);
    const la = String(row.learning_area || "").trim();
    const key = `${batchId}::${lid}::${la}`;
    if (seenSql.has(key)) continue;
    seenSql.add(key);
    audit.push({
      institution_id: INSTITUTION_ID,
      batch_id: batchId,
      batch_number: row.batch_number,
      learner_id: lid,
      learning_area: la,
      marks: row.marks,
      mirror_kind: row.mirror_kind,
      action: "delete_sql_mirror_pp1"
    });
    if (DRY_RUN) continue;
    try {
      const res = await query(
        `DELETE FROM exam_marks_records WHERE id=? AND institution_id=?`,
        [row.id, INSTITUTION_ID]
      );
      deleted += Number(res?.affectedRows ?? res?.changedRows ?? 1);
    } catch (_) { /* continue */ }
  }

  const logDir = path.dirname(LOG);
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(LOG, JSON.stringify({
    timestamp: new Date().toISOString(),
    mode: DRY_RUN ? "dry-run" : "apply",
    institution_id: INSTITUTION_ID,
    rows_targeted: audit.length,
    rows_deleted: deleted,
    samples: audit.slice(0, 40),
    audit
  }, null, 2));

  if (!DRY_RUN && deleted > 0) {
    try { cacheService.invalidateMeritReportCache?.(INSTITUTION_ID); } catch (_) { /* optional */ }
  }

  console.log(JSON.stringify({
    log_file: LOG,
    rows_targeted: audit.length,
    rows_deleted: deleted,
    batches_scanned: batches.length
  }, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Legacy English PP1 fix failed:", err.message || err);
  process.exit(1);
});
