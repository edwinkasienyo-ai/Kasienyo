#!/usr/bin/env node
"use strict";

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pdf = require("pdf-parse");
const { parseGradeText } = require("../src/services/joelOminoPdfParser");

const REFERENCE = process.argv[2] || "C:/Users/PSC-0013/Downloads/GRADE NINE HEADSTART TERM 2 2026 (1).pdf";
const SYSTEM = process.argv[3] || "C:/Users/PSC-0013/Documents/IMIS Dashboard _ Institutional Operations Console.pdf";
const ENDTERM_REF = process.argv[4] || "";
const ENDTERM_SYS = process.argv[5] || "";

async function extractPdfText(filePath) {
  const buf = fs.readFileSync(filePath);
  const data = await pdf(buf);
  return data.text;
}

function parseMeritFromText(text, headStart = true) {
  const rows = parseGradeText(9, text, { head_start: headStart });
  // Sort by position if available, else by total desc
  const withPos = rows.filter((r) => r.position != null);
  withPos.sort((a, b) => a.position - b.position);
  return withPos.length ? withPos : rows.sort((a, b) => (b.total || 0) - (a.total || 0));
}

function normalizeForCompare(name) {
  return String(name || "")
    .replace(/\s+/g, " ")
    .replace(/[^A-Z\s\-']/gi, "")
    .trim()
    .toUpperCase()
    .replace(/\bSTANDLEY\b/g, "STANLEY");
}

function compareLists(refRows, sysRows, label) {
  console.log(`\n=== ${label} ===`);
  console.log(`Reference count: ${refRows.length}, System count: ${sysRows.length}`);

  const refByPos = new Map();
  refRows.forEach((r, i) => {
    const pos = r.position || i + 1;
    refByPos.set(pos, r);
  });

  const sysByPos = new Map();
  sysRows.forEach((r, i) => {
    const pos = r.position || i + 1;
    sysByPos.set(pos, r);
  });

  const maxRank = Math.max(refRows.length, sysRows.length, 262);
  let matched = 0;
  let nameMismatch = 0;
  let totalMismatch = 0;
  let missingInSys = 0;
  let missingInRef = 0;
  const examples = [];

  for (let rank = 1; rank <= maxRank; rank += 1) {
    const ref = refByPos.get(rank);
    const sys = sysByPos.get(rank);
    if (!ref && !sys) continue;
    if (!ref) {
      missingInRef += 1;
      if (examples.length < 15) examples.push({ rank, issue: "missing_in_ref", sys: sys?.full_name, sysTotal: sys?.total });
      continue;
    }
    if (!sys) {
      missingInSys += 1;
      if (examples.length < 15) examples.push({ rank, issue: "missing_in_sys", ref: ref.full_name, refTotal: ref.total });
      continue;
    }
    const refName = normalizeForCompare(ref.full_name);
    const sysName = normalizeForCompare(sys.full_name);
    const nameOk = refName === sysName || refName.includes(sysName) || sysName.includes(refName);
    const totalOk = ref.total == null || sys.total == null || Math.abs(Number(ref.total) - Number(sys.total)) <= 2;
    if (nameOk && totalOk) {
      matched += 1;
    } else {
      if (!nameOk) nameMismatch += 1;
      if (!totalOk) totalMismatch += 1;
      if (examples.length < 30) {
        examples.push({
          rank,
          issue: !nameOk ? "name_mismatch" : "total_mismatch",
          ref: ref.full_name,
          sys: sys.full_name,
          refTotal: ref.total,
          sysTotal: sys.total
        });
      }
    }
  }

  console.log(`Matched (name+total): ${matched}`);
  console.log(`Name mismatches: ${nameMismatch}`);
  console.log(`Total mismatches: ${totalMismatch}`);
  console.log(`Missing in system: ${missingInSys}`);
  console.log(`Missing in reference: ${missingInRef}`);
  if (examples.length) {
    console.log("\nKey examples:");
    examples.forEach((e) => console.log(JSON.stringify(e)));
  }
  return { matched, nameMismatch, totalMismatch, missingInSys, missingInRef, refCount: refRows.length, sysCount: sysRows.length };
}

async function main() {
  for (const f of [REFERENCE, SYSTEM]) {
    if (!fs.existsSync(f)) {
      console.error(`File not found: ${f}`);
      process.exit(1);
    }
  }

  console.log("Parsing reference:", REFERENCE);
  const refText = await extractPdfText(REFERENCE);
  const refRows = parseMeritFromText(refText, true);

  console.log("Parsing system:", SYSTEM);
  const sysText = await extractPdfText(SYSTEM);
  const sysRows = parseMeritFromText(sysText, true);

  compareLists(refRows, sysRows, "G9 Head Start Term 2");

  if (ENDTERM_REF && ENDTERM_SYS && fs.existsSync(ENDTERM_REF) && fs.existsSync(ENDTERM_SYS)) {
    const etRefText = await extractPdfText(ENDTERM_REF);
    const etSysText = await extractPdfText(ENDTERM_SYS);
    const etRefRows = parseMeritFromText(etRefText, false);
    const etSysRows = parseMeritFromText(etSysText, false);
    compareLists(etRefRows, etSysRows, "End Term");
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
