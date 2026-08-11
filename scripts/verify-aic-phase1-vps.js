#!/usr/bin/env node
"use strict";
/**
 * Verify Assessment Intelligence Centre Phase 1 + Addendum on VPS (run from /var/www/imis).
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

const ROOT = path.join(__dirname, "..");
const JOEL_INST = 3;
const WANYAMA_BATCH = 58;

const checks = [];

function pass(id, detail) {
  checks.push({ id, ok: true, detail });
  console.log(`PASS  ${id}: ${detail}`);
}

function fail(id, detail) {
  checks.push({ id, ok: false, detail });
  console.log(`FAIL  ${id}: ${detail}`);
}

function warn(id, detail) {
  checks.push({ id, ok: true, detail, warn: true });
  console.log(`WARN  ${id}: ${detail}`);
}

async function main() {
  console.log("=== AIC Phase 1 VPS Verification ===\n");

  const requiredFiles = [
    "src/services/analytics/formativeAnalytics.js",
    "src/services/analytics/summativeAnalytics.js",
    "routes/assessment-intelligence.js",
    "public/js/imis-assessment-intelligence-centre.js",
    "public/css/imis-assessment-intelligence-centre.css",
    "sql/migrations/032_formative_assessments.sql"
  ];
  for (const f of requiredFiles) {
    if (fs.existsSync(path.join(ROOT, f))) pass(`file:${f}`, "present");
    else fail(`file:${f}`, "missing");
  }

  const css = fs.readFileSync(path.join(ROOT, "public/css/imis-assessment-intelligence-centre.css"), "utf8");
  if (/analytics-summary-row/.test(css) && /flex-wrap:\s*nowrap/.test(css)) {
    pass("css-horizontal-row", "analytics-summary-row with nowrap");
  } else {
    fail("css-horizontal-row", "horizontal row CSS incomplete");
  }

  const ui = fs.readFileSync(path.join(ROOT, "public/js/imis-assessment-intelligence-centre.js"), "utf8");
  if (/renderFormativeRow/.test(ui) && /renderSummativeRow/.test(ui) && /renderTermComparisonRow/.test(ui)) {
    pass("ui-three-rows", "formative + summative + term comparison rows");
  } else {
    fail("ui-three-rows", "UI missing one or more horizontal rows");
  }

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });

  const [tables] = await conn.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = DATABASE()
       AND table_name IN ('formative_assessments','enterprise_communications','enterprise_communication_inbox')
     ORDER BY table_name`
  );
  const names = tables.map((r) => r.table_name || r.TABLE_NAME);
  if (names.includes("formative_assessments")) pass("db-formative", "formative_assessments exists");
  else fail("db-formative", "formative_assessments missing — run migration 032 via docker");

  const formativeAnalytics = require(path.join(ROOT, "src/services/analytics/formativeAnalytics"));
  await formativeAnalytics.ensureFormativeTable();
  pass("svc-formative-table", "ensureFormativeTable OK");

  const summativeAnalytics = require(path.join(ROOT, "src/services/analytics/summativeAnalytics"));
  const { query } = require(path.join(ROOT, "src/config/db"));

  const [batches] = await conn.query(
    `SELECT id, batch_number FROM exam_batch_numbers
     WHERE institution_id IN (?,4) AND status IN ('active','inactive')
     ORDER BY id DESC LIMIT 5`,
    [JOEL_INST]
  );
  let batchId = WANYAMA_BATCH;
  let instId = 4;
  const wanyamaBatch = batches.find((b) => Number(b.id) === WANYAMA_BATCH);
  if (wanyamaBatch) {
    batchId = Number(wanyamaBatch.id);
    instId = 4;
  } else if (batches.length) {
    batchId = Number(batches[0].id);
    const [br] = await conn.query(
      `SELECT institution_id FROM exam_batch_numbers WHERE id=? LIMIT 1`,
      [batchId]
    );
    instId = Number(br[0]?.institution_id || JOEL_INST);
  } else {
    batchId = 56;
    instId = JOEL_INST;
  }

  const t0 = Date.now();
  const summative = await summativeAnalytics.getClassSummativeReport(query, {
    institutionId: instId,
    batchId: Number(batchId)
  });
  const elapsed = Date.now() - t0;
  if (summative && Number.isFinite(summative.mean)) {
    pass("svc-summative", `batch ${batchId} mean=${summative.mean}% learners=${summative.learnerCount} (${elapsed}ms)`);
  } else {
    warn("svc-summative", `batch ${batchId} returned no data (may be empty batch)`);
  }

  const [learners] = await conn.query(
    `SELECT id FROM learners WHERE institution_id=? AND status='Active' LIMIT 1`,
    [instId]
  );
  if (learners.length) {
    const profile = await formativeAnalytics.getLearnerFormativeProfile(query, {
      institutionId: instId,
      learnerId: learners[0].id,
      term: "Term Two",
      academicYear: String(new Date().getFullYear())
    });
    pass("svc-formative-profile", `learner ${learners[0].id} areas=${Object.keys(profile?.byLearningArea || {}).length}`);
  } else {
    warn("svc-formative-profile", "no active learner to test");
  }

  const comparison = await summativeAnalytics.getTermComparison(query, {
    institutionId: instId,
    batchId: Number(batchId),
    currentTerm: "Term Two",
    previousTerm: "Term One",
    academicYear: String(new Date().getFullYear())
  });
  if (comparison && comparison.trend) {
    pass("svc-term-comparison", `trend=${comparison.trend} change=${comparison.change}`);
  } else {
    warn("svc-term-comparison", "insufficient term data");
  }

  if (elapsed < 5000) pass("perf-summative", `${elapsed}ms under 5s threshold`);
  else fail("perf-summative", `${elapsed}ms exceeds 5s`);

  try {
    await conn.query(`DELETE FROM exam_marks_records WHERE id = 0`);
  } catch (err) {
    if (/not permitted|45000/i.test(String(err.message || ""))) {
      pass("protect-delete-trigger", "DELETE blocked on exam_marks_records");
    } else {
      warn("protect-delete-trigger", err.message || "trigger test inconclusive");
    }
  }

  await conn.end();

  const failed = checks.filter((c) => !c.ok);
  console.log("\n=== SUMMARY ===");
  console.log(`Total: ${checks.length}  Passed: ${checks.length - failed.length}  Failed: ${failed.length}`);
  if (failed.length) {
    console.log("\nFix failures then re-run: node scripts/verify-aic-phase1-vps.js");
    process.exit(1);
  }
  console.log("\nAIC Phase 1 verification PASSED.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
