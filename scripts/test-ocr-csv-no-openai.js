#!/usr/bin/env node
"use strict";

/** Smoke test: CSV extraction works without OPENAI_API_KEY */
const { extractFromFile } = require("../src/services/ocr/extractionRouter");
const { getOcrProviderInfo } = require("../src/services/ocr/cloudOcrProvider");

const csv = Buffer.from("Name,Mark\nAlice Achieng,78\nBrian Otieno,65\n", "utf8");

async function main() {
  const info = getOcrProviderInfo();
  console.log("OCR provider:", JSON.stringify(info));
  const rows = await extractFromFile(
    { buffer: csv, originalname: "test-marks.csv" },
    { learningArea: "English", grade: "Grade 8" }
  );
  console.log("CSV rows parsed:", rows.length, rows.slice(0, 2));
  if (!rows.length) throw new Error("Expected CSV rows");
  console.log("OK: upload path works without OpenAI for CSV");
}

main().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
