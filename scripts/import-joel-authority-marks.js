#!/usr/bin/env node
"use strict";

/**
 * Joel Omino authority marks import — wipe & replace from attached PDFs:
 *   Term 2 Head Start G9
 *   Term 1 End Term G1–9
 *   Term 2 Mid Term G1–5,7–9 (G6 skipped — no PDF)
 *
 * Usage:
 *   node scripts/import-joel-authority-marks.js --all
 *   node scripts/import-joel-authority-marks.js --headstart
 *   node scripts/import-joel-authority-marks.js --end-term
 *   node scripts/import-joel-authority-marks.js --mid-term
 *   node scripts/import-joel-authority-marks.js --all --reparse
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { parseHeadStartPdf, parseAllGradePdfs } = require("../src/services/joelOminoPdfParser");
const { parseAllMidTermProvisionalPdfs } = require("../src/services/joelOminoProvisionalMeritParser");
const {
  resyncHeadStartToExistingBatch,
  resyncEndTermToExistingBatch,
  resyncMidTermToExistingBatch
} = require("../src/services/joelOminoAuthorityImportService");

const DATA_DIR = path.join(__dirname, "data", "joel-omino-parsed");

function argHas(flag) {
  return process.argv.includes(flag);
}

async function loadOrParse(cacheName, parseFn) {
  const jsonPath = path.join(DATA_DIR, cacheName);
  if (fs.existsSync(jsonPath) && !argHas("--reparse")) {
    return JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  }
  const parsed = await parseFn();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(jsonPath, JSON.stringify(parsed, null, 2));
  return parsed;
}

async function importHeadStart() {
  console.log("\n=== Grade 9 Head Start Term 2 ===");
  const parsed = await loadOrParse("headstart-g9-term2-2026-authority.json", () =>
    parseHeadStartPdf(9, process.env.JOEL_HEADSTART_PDF || undefined)
  );
  const paperCount = parsed.grades?.[9]?.learners?.length || 0;
  console.log(`Parsed ${paperCount} learners from PDF`);
  const summary = await resyncHeadStartToExistingBatch(parsed, null, {});
  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

async function importEndTerm() {
  console.log("\n=== Term 1 End Term Grades 1–9 ===");
  const parsed = await loadOrParse("end-term-2026-term1-authority.json", () => parseAllGradePdfs());
  console.log("Parsed by grade:", parsed.summary?.by_grade);
  const summary = await resyncEndTermToExistingBatch(parsed);
  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

async function importMidTerm() {
  console.log("\n=== Term 2 Mid Term (Provisional Merit PDFs) ===");
  const parsed = await loadOrParse("midterm-2026-term2-authority.json", () => parseAllMidTermProvisionalPdfs());
  console.log("Parsed summary:", parsed.summary);
  const summary = await resyncMidTermToExistingBatch(parsed);
  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

async function main() {
  const runAll = argHas("--all") || (!argHas("--headstart") && !argHas("--end-term") && !argHas("--mid-term"));
  const out = {};

  if (runAll || argHas("--headstart")) out.headstart = await importHeadStart();
  if (runAll || argHas("--end-term")) out.end_term = await importEndTerm();
  if (runAll || argHas("--mid-term")) out.mid_term = await importMidTerm();

  console.log("\n=== AUTHORITY IMPORT COMPLETE ===");
  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Authority import failed:", err.message || err);
  process.exit(1);
});
