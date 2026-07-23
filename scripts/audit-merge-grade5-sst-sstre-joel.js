#!/usr/bin/env node
"use strict";

/**
 * Joel Omino (#3) Grade 5 only: SST/SSTRE are the same learning area.
 * Operates on academic_marks (the institution merit source) AND exam_marks_records.
 *
 *  - If a learner has SSTRE marks but no Social Studies -> move to Social Studies.
 *  - If a learner has both -> keep Social Studies, delete SSTRE.
 *  - Remove all Grade 5 SSTRE rows afterwards.
 *  - Invalidate institution merit cache (no heavy re-moderation).
 *
 * Usage:
 *   node scripts/audit-merge-grade5-sst-sstre-joel.js --dry-run
 *   node scripts/audit-merge-grade5-sst-sstre-joel.js --apply
 */

require("dotenv").config();

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const GRADE = "Grade 5";
const SST = "Social Studies";

function parseArgs(argv) {
  return { dryRun: !argv.includes("--apply") };
}

function hasVal(row) {
  return row && row.marks != null && row.marks !== "";
}

async function mergeTable(query, table, dryRun, report) {
  const cols = table === "academic_marks"
    ? "id, learner_id, learner_name, subject AS la, marks, percentage, exam_type, term, year, cbc_grade_band"
    : "m.id, m.learner_id, m.learning_area AS la, m.marks, m.special_code, m.batch_id";

  let sstreRows;
  let sstRows;
  if (table === "academic_marks") {
    sstreRows = await query(
      `SELECT ${cols} FROM academic_marks
       WHERE institution_id = ? AND grade = ? AND LOWER(TRIM(subject)) = 'sstre'
       ORDER BY learner_id`,
      [JOEL_INST, GRADE]
    );
    sstRows = await query(
      `SELECT learner_id, subject, marks FROM academic_marks
       WHERE institution_id = ? AND grade = ? AND LOWER(TRIM(subject)) IN ('social studies','sst')`,
      [JOEL_INST, GRADE]
    );
  } else {
    sstreRows = await query(
      `SELECT ${cols} FROM exam_marks_records m
       JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       WHERE m.institution_id = ? AND l.grade = ? AND LOWER(TRIM(m.learning_area)) = 'sstre'`,
      [JOEL_INST, GRADE]
    );
    sstRows = await query(
      `SELECT m.learner_id, m.learning_area AS subject, m.marks FROM exam_marks_records m
       JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       WHERE m.institution_id = ? AND l.grade = ? AND LOWER(TRIM(m.learning_area)) IN ('social studies','sst')`,
      [JOEL_INST, GRADE]
    );
  }

  const sstByLearner = new Map();
  sstRows.forEach((r) => {
    if (!sstByLearner.has(Number(r.learner_id))) sstByLearner.set(Number(r.learner_id), []);
    sstByLearner.get(Number(r.learner_id)).push(r);
  });

  const t = { table, sstre_rows: sstreRows.length, sst_rows: sstRows.length, transfers: [], deletes_dup: [] };

  for (const row of sstreRows) {
    const existing = (sstByLearner.get(Number(row.learner_id)) || []).find((r) => hasVal(r));
    if (existing) {
      t.deletes_dup.push({ id: row.id, learner_id: row.learner_id });
    } else {
      t.transfers.push(row);
    }
  }

  report.tables.push(t);

  if (dryRun) return;

  for (const row of t.transfers) {
    if (table === "academic_marks") {
      await query(
        `UPDATE academic_marks SET subject = ?, updated_at = NOW()
         WHERE id = ? AND institution_id = ?`,
        [SST, row.id, JOEL_INST]
      );
    } else {
      await query(
        `INSERT INTO exam_marks_records
         (institution_id, batch_id, learner_id, learning_area, marks, special_code, status)
         VALUES (?,?,?,?,?,?, 'entered')
         ON DUPLICATE KEY UPDATE marks = IF(marks IS NULL, VALUES(marks), marks), status='entered', updated_at=NOW()`,
        [JOEL_INST, row.batch_id, row.learner_id, SST, row.marks, row.special_code || null]
      );
      await query(`DELETE FROM exam_marks_records WHERE id = ? AND institution_id = ?`, [row.id, JOEL_INST]);
    }
  }

  for (const d of t.deletes_dup) {
    if (table === "academic_marks") {
      await query(`DELETE FROM academic_marks WHERE id = ? AND institution_id = ?`, [d.id, JOEL_INST]);
    } else {
      await query(`DELETE FROM exam_marks_records WHERE id = ? AND institution_id = ?`, [d.id, JOEL_INST]);
    }
  }

  // Safety net: drop any remaining Grade 5 SSTRE rows in this table.
  if (table === "academic_marks") {
    await query(
      `DELETE FROM academic_marks WHERE institution_id = ? AND grade = ? AND LOWER(TRIM(subject)) = 'sstre'`,
      [JOEL_INST, GRADE]
    );
  } else {
    await query(
      `DELETE m FROM exam_marks_records m
       JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       WHERE m.institution_id = ? AND l.grade = ? AND LOWER(TRIM(m.learning_area)) = 'sstre'`,
      [JOEL_INST, GRADE]
    );
  }
}

async function main() {
  const { dryRun } = parseArgs(process.argv.slice(2));
  const { query } = require("../src/config/db");

  console.log(`[IMIS] Grade 5 SST/SSTRE merge — Joel Omino #${JOEL_INST}`);
  console.log(`[IMIS] Mode: ${dryRun ? "DRY-RUN (no writes)" : "APPLY"}`);

  const report = { tables: [] };
  await mergeTable(query, "academic_marks", dryRun, report);
  await mergeTable(query, "exam_marks_records", dryRun, report);

  console.log("\n--- AUDIT SUMMARY ---");
  report.tables.forEach((t) => {
    console.log(`\n[${t.table}]`);
    console.log(`  SSTRE rows: ${t.sstre_rows} | Social Studies/SST rows: ${t.sst_rows}`);
    console.log(`  Transfer SSTRE -> Social Studies: ${t.transfers.length}`);
    console.log(`  Delete duplicate SSTRE (SST kept): ${t.deletes_dup.length}`);
    t.transfers.slice(0, 10).forEach((r, i) => {
      console.log(`    ${i + 1}. learner #${r.learner_id} ${r.learner_name || ""} SSTRE=${r.marks} -> Social Studies`);
    });
  });

  const totalSstre = report.tables.reduce((n, t) => n + t.sstre_rows, 0);
  if (!totalSstre) {
    console.log("\n[IMIS] No Grade 5 SSTRE rows in any table. Nothing to merge.");
    process.exit(0);
  }

  if (dryRun) {
    console.log("\n[IMIS] Dry-run complete. Re-run with --apply to execute.");
    process.exit(0);
  }

  try {
    const meritSvc = require("../src/services/institutionMeritReportService");
    if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
      await meritSvc.invalidateInstitutionMeritReportCache(JOEL_INST);
      console.log("\n[IMIS] Institution merit report cache invalidated.");
    }
  } catch (e) {
    console.warn(`[IMIS] Cache invalidation warning: ${e.message}`);
  }

  // Verify
  const remain = await query(
    `SELECT COUNT(*) AS c FROM academic_marks WHERE institution_id = ? AND grade = ? AND LOWER(TRIM(subject)) = 'sstre'`,
    [JOEL_INST, GRADE]
  );
  console.log(`[IMIS] Remaining Grade 5 SSTRE rows in academic_marks: ${remain[0]?.c ?? "?"}`);
  console.log("[IMIS] Done. Hard-refresh merit list (Ctrl+Shift+R). Grade 5 should show SST only.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Failed:", err.message || err);
  process.exit(1);
});
