#!/usr/bin/env node
"use strict";

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { parseAllGradePdfs } = require("../src/services/joelOminoPdfParser");

async function main() {
  const parsed = await parseAllGradePdfs();
  const outDir = path.join(__dirname, "data", "joel-omino-parsed");
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, "end-term-2026-term1.json");
  fs.writeFileSync(outFile, JSON.stringify(parsed, null, 2));
  console.log("[IMIS] Parsed Joel Omino end-term results:");
  console.log(JSON.stringify(parsed.summary, null, 2));
  console.log(`[IMIS] Saved: ${outFile}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Parse failed:", err.message || err);
  process.exit(1);
});
