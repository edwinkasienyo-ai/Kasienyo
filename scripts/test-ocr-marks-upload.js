#!/usr/bin/env node
"use strict";

/**
 * Smoke test for OCR mark sheet upload parsing (no DB writes).
 * Usage: node scripts/test-ocr-marks-upload.js [--file path/to/sample.xlsx]
 */

const fs = require("fs");
const path = require("path");
const { extractFromFile } = require("../src/services/ocr/extractionRouter");
const { matchLearners } = require("../src/services/ocr/learnerMatcher");
const { validateMarksAgainstSubjectConfig } = require("../src/services/ocr/markValidation");
const { getOcrProviderInfo } = require("../src/services/ocr/cloudOcrProvider");

const sampleRoster = [
  { id: 1, full_name: "JANE DOE", admission_number: "001", grade: "Grade 9", stream: "Orange" },
  { id: 2, full_name: "JOHN SMITH", admission_number: "002", grade: "Grade 9", stream: "Orange" },
  { id: 3, full_name: "MARY ANN WHITNEY", admission_number: "003", grade: "Grade 9", stream: "Blue" }
];

async function runTabularFixture() {
  const rows = [
    ["No.", "Name", "PP1", "PP2"],
    [1, "JANE DOE", 31, 12],
    [2, "JON SMITH", 28, 15],
    [3, "MARYANNE WHITNEY", 25, 18]
  ];
  const { parseTabularRows } = require("../src/services/ocr/tabularParser");
  const extracted = parseTabularRows(rows, { selectedComponents: ["pp1", "pp2"] });
  const matched = matchLearners(extracted, sampleRoster);
  const validated = validateMarksAgainstSubjectConfig(matched, {
    learningArea: "English",
    grade: "Grade 9",
    selectedComponents: ["pp1", "pp2"]
  });
  return { extracted, matched, validated };
}

async function runFile(filePath) {
  const buffer = fs.readFileSync(filePath);
  const file = { buffer, originalname: path.basename(filePath) };
  const extracted = await extractFromFile(file, { selectedComponents: ["both"] });
  const matched = matchLearners(extracted, sampleRoster);
  const validated = validateMarksAgainstSubjectConfig(matched, {
    learningArea: "English",
    grade: "Grade 9",
    selectedComponents: ["both"]
  });
  return { extracted, matched, validated };
}

function summarize(label, validated) {
  const high = validated.filter((r) => r.matchConfidence === "High").length;
  const med = validated.filter((r) => r.matchConfidence === "Medium").length;
  const low = validated.filter((r) => r.matchConfidence === "Low").length;
  const review = validated.filter((r) => r.needsReview).length;
  console.log(`\n=== ${label} ===`);
  console.log(`Rows: ${validated.length} | High: ${high} | Medium: ${med} | Low: ${low} | Needs review: ${review}`);
  validated.slice(0, 5).forEach((r, i) => {
    console.log(`  ${i + 1}. "${r.extractedName}" -> ${r.matchedLearnerName || "—"} (${r.matchConfidence}) marks=${JSON.stringify(r.validatedMarks?.map((m) => m.normalizedValue))}`);
  });
}

async function main() {
  console.log("OCR provider:", getOcrProviderInfo());
  const fixture = await runTabularFixture();
  summarize("Tabular fixture", fixture.validated);

  const fileIdx = process.argv.indexOf("--file");
  const filePath = fileIdx >= 0 ? (process.argv[fileIdx + 1] || "").trim() : "";
  if (filePath && fs.existsSync(filePath)) {
    const fileResult = await runFile(filePath);
    summarize(`File: ${path.basename(filePath)}`, fileResult.validated);
  } else {
    console.log("\nTip: pass --file path/to/sample.xlsx to test a real upload file.");
  }
  console.log("\nPreview-only test complete — no marks were saved.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
