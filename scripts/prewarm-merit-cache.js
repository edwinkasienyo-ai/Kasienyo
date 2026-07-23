#!/usr/bin/env node
"use strict";
/**
 * Pre-warm Joel Omino merit report into Redis so many users hit cache, not DB.
 * Cron: every 15 min via install-vps-crons.sh
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
process.env.MERIT_SKIP_QR = process.env.MERIT_SKIP_QR || "1";
const { query } = require("../src/config/db");
const { buildInstitutionMeritReport } = require("../src/services/institutionMeritReportService");

const INSTITUTION_ID = Number(process.env.MERIT_PREWARM_INSTITUTION_ID || 3);
const BATCH = String(process.env.MERIT_PREWARM_BATCH || "26-27-02-MT-ALL-001").trim();

async function main() {
  const started = Date.now();
  const report = await buildInstitutionMeritReport(query, INSTITUTION_ID, {
    batch_number: BATCH,
    exam_type: "Mid Term",
    term: "Term 2",
    academic_year: "2026/2027",
    institution_view: true
  });
  if (report?.error) {
    console.log("[prewarm] skipped:", report.error);
    process.exit(0);
  }
  const grades = report?.gradeSummary?.length || Object.keys(report?.fullMeritByGrade || {}).length || 0;
  console.log(`[prewarm] OK institution=${INSTITUTION_ID} batch=${BATCH} grades=${grades} ms=${Date.now() - started}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[prewarm] fail:", err?.message || err);
  process.exit(1);
});
