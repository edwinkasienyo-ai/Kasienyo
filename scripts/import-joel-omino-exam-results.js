#!/usr/bin/env node
"use strict";

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { parseAllGradePdfs } = require("../src/services/joelOminoPdfParser");
const { importJoelOminoExamResultsWithOptions } = require("../src/services/joelOminoExamImportService");

async function main() {
  const jsonPath = path.join(__dirname, "data", "joel-omino-parsed", "end-term-2026-term1.json");
  let parsed;
  if (fs.existsSync(jsonPath) && !process.argv.includes("--reparse")) {
    parsed = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    console.log("[IMIS] Using cached parse:", jsonPath);
  } else {
    console.log("[IMIS] Parsing PDFs…");
    parsed = await parseAllGradePdfs();
    fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
    fs.writeFileSync(jsonPath, JSON.stringify(parsed, null, 2));
  }

  if (process.argv.includes("--resync")) {
    console.log("[IMIS] Resyncing End Term 1 marks to existing batch…");
  } else {
    console.log("[IMIS] Importing learners + exam results for Joel Omino…");
  }
  const summary = await importJoelOminoExamResultsWithOptions(parsed, {
    clear_first: !process.argv.includes("--resync"),
    resync_existing_batch: process.argv.includes("--resync")
  });
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Import failed:", err.message || err);
  process.exit(1);
});
