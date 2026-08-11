#!/usr/bin/env node
"use strict";
/**
 * Audit Assessment & Academic canonical batches and submodule API readiness.
 * Usage: node scripts/audit-assessment-academic.js
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const { filterCanonicalBatches, isInstitutionCodedBatch } = require("../src/services/assessmentAcademic/canonicalBatchFilter");

const JOEL = 3;
const WANYAMA = 4;
const JOEL_KEEP = [57, 32, 84, 56];
const WANYAMA_KEEP = [58];

async function batchStats(institutionId, batchId) {
  const [batch] = await query(
    `SELECT id, batch_number, status, academic_year, term, exam_session, grade
     FROM exam_batch_numbers WHERE institution_id=? AND id=? LIMIT 1`,
    [institutionId, batchId]
  );
  if (!batch) return { id: batchId, missing: true };

  const [reg] = await query(
    `SELECT COUNT(DISTINCT learner_id) AS c FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  );
  const [marks] = await query(
    `SELECT COUNT(*) AS c, COUNT(DISTINCT learner_id) AS learners
     FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [institutionId, batchId]
  );
  const gradeRows = await query(
    `SELECT grade, COUNT(DISTINCT learner_id) AS learners
     FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=?
     GROUP BY grade ORDER BY grade`,
    [institutionId, batchId]
  );
  const grades = Array.isArray(gradeRows) ? gradeRows : [];
  return {
    ...batch,
    registrations: Number(reg?.c || 0),
    mark_rows: Number(marks?.c || 0),
    learners_with_marks: Number(marks?.learners || 0),
    grades: grades.map((g) => ({ grade: g.grade, learners: Number(g.learners) }))
  };
}

async function listExtraBatches(institutionId, keepIds) {
  const rows = await query(
    `SELECT id, batch_number, status FROM exam_batch_numbers WHERE institution_id=? ORDER BY id`,
    [institutionId]
  );
  const keep = new Set(keepIds);
  return rows.filter((r) => !keep.has(Number(r.id)));
}

async function main() {
  console.log("=== Assessment & Academic Audit ===\n");
  console.log("Canonical Joel IDs:", JOEL_KEEP.join(", "));
  console.log("Canonical Wanyama IDs:", WANYAMA_KEEP.join(", "));

  const joelExtra = await listExtraBatches(JOEL, JOEL_KEEP);
  const wanyamaExtra = await listExtraBatches(WANYAMA, WANYAMA_KEEP);

  console.log("\n--- Batch inventory ---");
  console.log(`Joel extra batches (should be 0): ${joelExtra.length}`);
  if (joelExtra.length) joelExtra.forEach((b) => console.log(`  STALE id=${b.id} ${b.batch_number} [${b.status}]`));

  console.log(`Wanyama extra batches (should be 0): ${wanyamaExtra.length}`);
  if (wanyamaExtra.length) wanyamaExtra.forEach((b) => console.log(`  STALE id=${b.id} ${b.batch_number} [${b.status}]`));

  console.log("\n--- Canonical batch detail ---");
  const allKeep = [
    ...JOEL_KEEP.map((id) => ({ inst: JOEL, id })),
    ...WANYAMA_KEEP.map((id) => ({ inst: WANYAMA, id }))
  ];
  const summary = [];
  for (const { inst, id } of allKeep) {
    const s = await batchStats(inst, id);
    summary.push(s);
    const instLabel = inst === JOEL ? "Joel" : "Wanyama";
    if (s.missing) {
      console.log(`❌ ${instLabel} id=${id} MISSING`);
      continue;
    }
    const pct =
      s.registrations > 0 ? Math.round((100 * s.learners_with_marks) / s.registrations) : 0;
    const statusIcon = s.status === "active" ? "✅" : "⚠️";
    console.log(
      `${statusIcon} ${instLabel} id=${s.id} ${s.batch_number} [${s.status}] — ${s.registrations} reg, ${s.learners_with_marks} with marks (${pct}%), ${s.mark_rows} mark rows`
    );
    console.log(`   ${s.academic_year} · ${s.term} · ${s.exam_session || "—"} · grades: ${s.grades.map((g) => `${g.grade}(${g.learners})`).join(", ")}`);
  }

  console.log("\n--- Submodule readiness (data layer) ---");
  const checks = [
    { id: "B1 Provisional Merit", ok: summary.every((s) => !s.missing && s.learners_with_marks > 0) },
    { id: "B2 Final Merit", ok: summary.every((s) => !s.missing && s.learners_with_marks > 0) },
    { id: "B4 Automatic Grading", ok: summary.some((s) => s.mark_rows > 100) },
    { id: "B5 Ranking", ok: summary.every((s) => !s.missing && s.learners_with_marks > 0) },
    { id: "C1 Learner Performance", ok: summary.every((s) => !s.missing && s.grades?.length > 0) },
    { id: "E1 Promotion Processing", ok: summary.every((s) => !s.missing && s.registrations > 0) },
    { id: "D1 Learners Assessment Report", ok: summary.every((s) => !s.missing && s.learners_with_marks > 0) }
  ];
  checks.forEach((c) => console.log(`${c.ok ? "✅" : "❌"} ${c.id}`));

  const pass = joelExtra.length === 0 && wanyamaExtra.length === 0 && summary.every((s) => !s.missing && s.status === "active");
  console.log(`\n=== Overall: ${pass ? "PASS" : "NEEDS ATTENTION"} ===`);
  process.exit(pass ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
