#!/usr/bin/env node
"use strict";

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { parseHeadStartDocx } = require("../src/services/joelOminoDocxParser");
const { resyncHeadStartToExistingBatch } = require("../src/services/joelOminoHeadStartImportService");
const { buildJoelMeritRow } = require("../src/services/joelOminoLearningAreaGroups");
const { query } = require("../src/config/db");
const { buildInstitutionMeritReport } = require("../src/services/institutionMeritReportService");

const DEFAULT_DOCX = "C:/Users/PSC-0013/Downloads/temp.docx";
const JSON_OUT = path.join(__dirname, "data", "joel-omino-parsed", "headstart-g9-term2-2026-docx.json");
const BATCH = "26-27-02-HS-9-001";
const INST = 3;

async function verifyAgainstReport(parsed) {
  const learners = parsed.grades?.[9]?.learners || parsed.grades?.["9"]?.learners || [];
  const report = await buildInstitutionMeritReport(query, INST, {
    batch_number: BATCH,
    exam_type: "Head Start",
    term: "Term 2",
    academic_year: "2026/2027",
    user: { full_name: "Verify", role: "HOI" }
  });
  if (report.error) throw new Error(report.error);

  const sysRows = (report.fullMeritByGrade?.[0]?.rows || []).map((r) => ({
    name: String(r.name || "").toUpperCase().replace(/\s+/g, " "),
    stream: String(r.stream || ""),
    total: Number(r.total),
    rank: Number(String(r.instRank || "").replace(/\D/g, "")) || 0
  }));
  const sysByKey = new Map(sysRows.map((r) => [`${r.stream}|${r.name}`, r]));

  let mismatches = 0;
  const examples = [];
  for (const ref of learners) {
    const key = `${ref.stream}|${ref.full_name}`;
    const sys = sysByKey.get(key);
    if (!sys) {
      mismatches += 1;
      if (examples.length < 10) examples.push({ issue: "missing_in_system", name: ref.full_name, stream: ref.stream });
      continue;
    }
    const joelTotal = buildJoelMeritRow(ref.subject_marks, "Grade 9").grandTotal;
    if (joelTotal !== ref.total || sys.total !== ref.total || sys.rank !== ref.position) {
      mismatches += 1;
      if (examples.length < 10) {
        examples.push({
          issue: "mismatch",
          name: ref.full_name,
          refTotal: ref.total,
          refPos: ref.position,
          sysTotal: sys.total,
          sysRank: sys.rank
        });
      }
    }
  }

  const rank5Ref = learners.filter((l) => l.position === 5);
  const rank5Sys = sysRows.filter((r) => r.rank === 5);

  return {
    import_count: learners.length,
    system_count: sysRows.length,
    mismatch_count: mismatches,
    rank_5_reference: rank5Ref.map((l) => ({ name: l.full_name, stream: l.stream, total: l.total })),
    rank_5_system: rank5Sys.map((r) => ({ name: r.name, stream: r.stream, total: r.total })),
    examples
  };
}

async function main() {
  const docxPath = process.argv.find((a) => a.endsWith(".docx")) || DEFAULT_DOCX;
  const parseOnly = process.argv.includes("--parse-only");
  const skipImport = process.argv.includes("--skip-import");

  if (!fs.existsSync(docxPath)) {
    throw new Error(`Docx not found: ${docxPath}`);
  }

  console.log("[IMIS] Parsing Head Start docx:", docxPath);
  const parsed = await parseHeadStartDocx(docxPath, 9);
  fs.mkdirSync(path.dirname(JSON_OUT), { recursive: true });
  fs.writeFileSync(JSON_OUT, JSON.stringify(parsed, null, 2));
  console.log("[IMIS] Saved parsed JSON:", JSON_OUT);
  console.log("[IMIS] Learners parsed:", parsed.summary.total_learners);

  if (parseOnly) {
    console.log(JSON.stringify(parsed.summary, null, 2));
    return;
  }

  if (!skipImport) {
    console.log("[IMIS] Resyncing batch", BATCH, "institution", INST);
    const summary = await resyncHeadStartToExistingBatch(parsed, INST, { actor_user_id: 1 });
    console.log("[IMIS] Import summary:", JSON.stringify(summary, null, 2));
  }

  const verification = await verifyAgainstReport(parsed);
  console.log("\n=== VERIFICATION ===");
  console.log(JSON.stringify(verification, null, 2));

  if (verification.import_count < 258 || verification.mismatch_count !== 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("[IMIS] import-hs9-from-docx failed:", err.message || err);
  process.exit(1);
});
