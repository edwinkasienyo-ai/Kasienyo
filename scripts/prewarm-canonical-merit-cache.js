#!/usr/bin/env node
"use strict";
/** Pre-warm merit cache for all five canonical AA batches. */
require("dotenv").config();
process.env.MERIT_SKIP_QR = process.env.MERIT_SKIP_QR || "1";
const { query } = require("../src/config/db");
const { buildInstitutionMeritReport } = require("../src/services/institutionMeritReportService");

const BATCHES = [
  { institutionId: 3, id: 57, batch_number: "042-CS-001-26-27-01-A-ET-ALL", exam_session: "End Term", term: "Term 1", academic_year: "2026/2027" },
  { institutionId: 3, id: 32, batch_number: "042-CS-001-26-27-02-B-HS-G9", exam_session: "Head Start", term: "Term 2", academic_year: "2026/2027" },
  { institutionId: 3, id: 84, batch_number: "042-CS-001-26-27-02-A-MT-ALL", exam_session: "Mid Term", term: "Term 2", academic_year: "2026/2027" },
  { institutionId: 3, id: 56, batch_number: "042-CS-001-26-27-02-C-ET-SEL", exam_session: "End Term", term: "Term 2", academic_year: "2026/2027" },
  { institutionId: 4, id: 58, batch_number: "043-CS-001-26-27-02-A-ET-G789", exam_session: "End Term", term: "Term 2", academic_year: "2026/2027" }
];

async function prewarmOne(b) {
  const t0 = Date.now();
  const report = await buildInstitutionMeritReport(query, b.institutionId, {
    batch_number: b.batch_number,
    exam_type: b.exam_session,
    term: b.term,
    academic_year: b.academic_year,
    institution_view: true
  });
  if (report?.error) {
    console.log(`[prewarm] SKIP id=${b.id} ${b.batch_number}: ${report.error}`);
    return false;
  }
  const grades = report?.gradeSummary?.length || Object.keys(report?.fullMeritByGrade || {}).length || 0;
  console.log(`[prewarm] OK id=${b.id} ${b.batch_number} grades=${grades} ms=${Date.now() - t0}`);
  return true;
}

async function main() {
  let ok = 0;
  for (const b of BATCHES) {
    if (await prewarmOne(b)) ok += 1;
  }
  console.log(`[prewarm] done ${ok}/${BATCHES.length}`);
  process.exit(ok === BATCHES.length ? 0 : 1);
}

main().catch((err) => {
  console.error("[prewarm] fail:", err?.message || err);
  process.exit(1);
});
