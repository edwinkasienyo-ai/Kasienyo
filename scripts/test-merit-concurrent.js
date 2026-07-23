#!/usr/bin/env node
"use strict";
/** Quick merit concurrency check (no HTTP auth). Run on VPS after deploy. */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
process.env.MERIT_SKIP_QR = process.env.MERIT_SKIP_QR || "1";
const { query } = require("../src/config/db");
const { buildInstitutionMeritReport, invalidateInstitutionMeritReportCache } = require("../src/services/institutionMeritReportService");

const INSTITUTION_ID = 3;
const OPTS = {
  batch_number: "26-27-02-MT-ALL-001",
  exam_type: "Mid Term",
  term: "Term 2",
  academic_year: "2026/2027",
  institution_view: true,
  user: { full_name: "Load Test", role: "HOI" }
};

async function runParallel(n, label) {
  const start = Date.now();
  const results = await Promise.all(
    Array.from({ length: n }, () => buildInstitutionMeritReport(query, INSTITUTION_ID, OPTS))
  );
  const ms = Date.now() - start;
  const errors = results.filter((r) => r?.error).length;
  const ok = results.length - errors;
  console.log(`[merit-concurrent] ${label}: n=${n} ok=${ok} err=${errors} wall_ms=${ms}`);
  return { ok, errors, ms };
}

async function main() {
  await invalidateInstitutionMeritReportCache(INSTITUTION_ID);
  await runParallel(1, "cold-single");
  await runParallel(20, "cached-20");
  await invalidateInstitutionMeritReportCache(INSTITUTION_ID);
  await runParallel(20, "cold-coalesced-20");
  process.exit(0);
}

main().catch((err) => {
  console.error("[merit-concurrent] fail:", err?.message || err);
  process.exit(1);
});
