#!/usr/bin/env node
"use strict";

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { parseHeadStartPdf } = require("../src/services/joelOminoPdfParser");
const { importJoelOminoHeadStartGrade9 } = require("../src/services/joelOminoHeadStartImportService");

async function main() {
  const defaultPdf = "C:/Users/PSC-0013/Downloads/GRADE NINE HEADSTART TERM 2 2026 (1).pdf";
  const pdfPath = process.argv.find((a) => a.endsWith(".pdf")) || defaultPdf;
  const reparse = process.argv.includes("--reparse");
  const jsonPath = path.join(__dirname, "data", "joel-omino-parsed", "headstart-g9-term2-2026.json");

  let parsed;
  if (fs.existsSync(jsonPath) && !reparse) {
    parsed = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    console.log("[IMIS] Using cached parse:", jsonPath);
  } else {
    console.log("[IMIS] Parsing Head Start PDF:", pdfPath);
    parsed = await parseHeadStartPdf(9, pdfPath);
    fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
    fs.writeFileSync(jsonPath, JSON.stringify(parsed, null, 2));
    console.log("[IMIS] Parsed learners:", parsed.summary.total_learners);
  }

  if (process.argv.includes("--resync")) {
    console.log("[IMIS] Resyncing Grade 9 Head Start marks to existing batch…");
  } else {
    console.log("[IMIS] Importing Grade 9 Head Start Term 2 2026/2027 (incremental)…");
  }
  const summary = await importJoelOminoHeadStartGrade9(parsed, {
    resync_existing_batch: process.argv.includes("--resync")
  });
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Head Start import failed:", err.message || err);
  process.exit(1);
});
