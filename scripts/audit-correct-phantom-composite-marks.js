#!/usr/bin/env node
"use strict";

/**
 * System-wide audit + correction for mirrored composite part marks (PP1=PP2 bug).
 *
 * Usage:
 *   node scripts/audit-correct-phantom-composite-marks.js --dry-run
 *   node scripts/audit-correct-phantom-composite-marks.js --apply
 *   node scripts/audit-correct-phantom-composite-marks.js --apply --institution 3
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
const DRY_RUN = !APPLY || process.argv.includes("--dry-run");

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const INSTITUTION_FILTER = arg("--institution", "");
const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const AUDIT_LOG = path.join(__dirname, `../logs/phantom-composite-audit-${ts}.json`);

async function tableExists(name) {
  const rows = await query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=? LIMIT 1`,
    [name]
  ).catch(() => []);
  return rows.length > 0;
}

async function backupTables() {
  const marksBackup = `exam_marks_records_backup_${ts.replace(/-/g, "")}`;
  await query(`CREATE TABLE \`${marksBackup}\` AS SELECT * FROM exam_marks_records`).catch((err) => {
    throw new Error(`Marks backup failed: ${err.message}`);
  });
  console.log(`[IMIS] Backup: ${marksBackup}`);
  let draftsBackup = null;
  if (await tableExists("exam_marks_drafts")) {
    draftsBackup = `exam_marks_drafts_backup_${ts.replace(/-/g, "")}`;
    await query(`CREATE TABLE \`${draftsBackup}\` AS SELECT * FROM exam_marks_drafts`).catch(() => {
      draftsBackup = null;
    });
    if (draftsBackup) console.log(`[IMIS] Backup: ${draftsBackup}`);
  }
  return { marksBackup, draftsBackup };
}

async function learnerGradesForBatch(institutionId, batchId) {
  const rows = await query(
    `SELECT learner_id, grade FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND learner_id IS NOT NULL`,
    [institutionId, batchId]
  ).catch(() => []);
  const map = new Map();
  rows.forEach((r) => {
    const lid = Number(r.learner_id);
    if (lid && r.grade) map.set(lid, r.grade);
  });
  return map;
}

function invalidPartialTotals(markRows, grade, learnerGrades) {
  const drops = [];
  const byLearner = new Map();
  markRows.forEach((m, idx) => {
    const lid = Number(m.learner_id);
    if (!byLearner.has(lid)) byLearner.set(lid, []);
    byLearner.get(lid).push({ m, idx });
  });
  byLearner.forEach((entries, lid) => {
    const g = learnerGrades.get(lid) || grade || "Grade 7";
    getColumnGroups(g).forEach((group) => {
      if (group.single) return;
      const partComps = (group.components || []).filter((c) => !c.total);
      const totalComp = (group.components || []).find((c) => c.total);
      if (!totalComp || partComps.length < 2) return;
      const totalEntry = totalComp.entryLa || (totalComp.subjects || [])[0];
      const totalHit = entries.find(({ m }) => areSameCompositePartLa(m.learning_area, totalEntry, g));
      if (!totalHit) return;
      const tv = Number(totalHit.m.marks);
      if (!Number.isFinite(tv)) return;
      const partVals = partComps.map((c) => {
        const entryLa = c.entryLa || (c.subjects || [])[0];
        const hit = entries.find(({ m }) => areSameCompositePartLa(m.learning_area, entryLa, g));
        const v = Number(hit?.m?.marks);
        return Number.isFinite(v) ? v : null;
      });
      const present = partVals.filter((v) => v != null);
      if (present.length >= partComps.length) return;
      if (present.length === 1 && Math.abs(tv - present[0]) < 0.05) {
        drops.push({ ...totalHit.m, idx: totalHit.idx, reason: "partial_single_part_total" });
      } else if (present.length === 1 && Math.abs(tv - present[0] * 2) < 0.05) {
        drops.push({ ...totalHit.m, idx: totalHit.idx, reason: "doubled_partial_total" });
      }
    });
  });
  return drops;
}

async function auditInstitution(institutionId, institutionName) {
  const batches = await query(
    `SELECT DISTINCT b.id, b.batch_number
     FROM exam_batch_numbers b
     INNER JOIN exam_marks_records m ON m.batch_id=b.id AND m.institution_id=b.institution_id
     WHERE b.institution_id=?
     ORDER BY b.id DESC`,
    [institutionId]
  ).catch(() => []);

  const grades = ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9"];
  let deleted = 0;
  const auditEntries = [];

  for (const batch of batches) {
    const batchId = Number(batch.id);
    const marksRows = await query(
      `SELECT id, learner_id, learning_area, marks, special_code, updated_at
       FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
      [institutionId, batchId]
    ).catch(() => []);
    if (!marksRows.length) continue;

    const learnerGrades = await learnerGradesForBatch(institutionId, batchId);
    const allPurge = [];
    for (const grade of grades) {
      const { purge } = partitionPhantomCompositePartMarks(marksRows, grade, { learnerGrades });
      purge.forEach((row) => {
        const key = `${row.learner_id}::${row.learning_area}`;
        if (!allPurge.some((p) => `${p.learner_id}::${p.learning_area}` === key)) allPurge.push(row);
      });
    }
    const partialTotals = invalidPartialTotals(marksRows, "Grade 7", learnerGrades);
    partialTotals.forEach((row) => {
      const key = `${row.learner_id}::${row.learning_area}`;
      if (!allPurge.some((p) => `${p.learner_id}::${p.learning_area}` === key)) allPurge.push(row);
    });

    if (!allPurge.length) continue;

    for (const row of allPurge) {
      const la = String(row.learning_area || "").trim();
      const lid = Number(row.learner_id);
      const entry = {
        institution_id: institutionId,
        institution_name: institutionName,
        batch_id: batchId,
        batch_number: batch.batch_number,
        learner_id: lid,
        learning_area: la,
        before_marks: row.marks,
        before_special_code: row.special_code,
        after_marks: null,
        after_special_code: null,
        action: "delete"
      };
      auditEntries.push(entry);
      if (DRY_RUN) continue;
      try {
        const res = await query(
          `DELETE FROM exam_marks_records
           WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?`,
          [institutionId, batchId, lid, la]
        );
        deleted += Number(res?.affectedRows ?? res?.changedRows ?? 1);
      } catch (_) { /* continue */ }
    }
  }

  if (!DRY_RUN && deleted > 0) {
    try { cacheService.invalidateMeritReportCache?.(institutionId); } catch (_) { /* optional */ }
  }

  return { institution_id: institutionId, institution_name: institutionName, rows_corrected: auditEntries.length, rows_deleted: deleted, entries: auditEntries };
}

async function main() {
  console.log(`[IMIS] Phantom composite audit — ${DRY_RUN ? "DRY RUN (detect only)" : "APPLY (correct)"}`);

  let backups = null;
  if (APPLY && !process.argv.includes("--skip-backup")) {
    backups = await backupTables();
  }

  let institutions = await query(
    `SELECT id, name, code FROM institutions ORDER BY id`
  ).catch(() => []);
  if (INSTITUTION_FILTER) {
    institutions = institutions.filter((i) => String(i.id) === String(INSTITUTION_FILTER));
  }

  const results = [];
  for (const inst of institutions) {
    const summary = await auditInstitution(Number(inst.id), inst.name || inst.code || String(inst.id));
    if (summary.rows_corrected > 0) results.push(summary);
  }

  const report = {
    timestamp: new Date().toISOString(),
    mode: DRY_RUN ? "dry-run" : "apply",
    backups,
    institutions_scanned: institutions.length,
    institutions_with_corrections: results.length,
    total_rows: results.reduce((s, r) => s + r.rows_corrected, 0),
    total_deleted: results.reduce((s, r) => s + r.rows_deleted, 0),
    by_institution: results.map((r) => ({
      institution_id: r.institution_id,
      institution_name: r.institution_name,
      rows_corrected: r.rows_corrected,
      rows_deleted: r.rows_deleted,
      samples: r.entries.slice(0, 8)
    })),
    audit_entries: results.flatMap((r) => r.entries)
  };

  const logDir = path.dirname(AUDIT_LOG);
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(AUDIT_LOG, JSON.stringify(report, null, 2));

  console.log(JSON.stringify({
    log_file: AUDIT_LOG,
    institutions_with_corrections: report.institutions_with_corrections,
    total_rows: report.total_rows,
    total_deleted: report.total_deleted,
    by_institution: report.by_institution
  }, null, 2));

  console.log(`[IMIS] Audit log: ${AUDIT_LOG}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Audit failed:", err.message || err);
  process.exit(1);
});
