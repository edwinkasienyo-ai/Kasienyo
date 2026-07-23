#!/usr/bin/env node
"use strict";

/**
 * Reconcile Joel Omino merit lists: paper PDF vs IMIS system.
 * Usage:
 *   node scripts/reconcile-joel-omino-merit.js hs9
 *   node scripts/reconcile-joel-omino-merit.js endterm
 *   node scripts/reconcile-joel-omino-merit.js all
 *   node scripts/reconcile-joel-omino-merit.js hs9 --fix   (reparse + resync)
 *   node scripts/reconcile-joel-omino-merit.js endterm --fix --reparse
 *   node scripts/reconcile-joel-omino-merit.js endterm --fix   (VPS: use uploaded JSON — do NOT use --reparse on VPS)
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { buildInstitutionMeritReport } = require("../src/services/institutionMeritReportService");
const { buildJoelMeritRow } = require("../src/services/joelOminoLearningAreaGroups");
const { parseHeadStartPdf, parseAllGradePdfs, normalizeName } = require("../src/services/joelOminoPdfParser");
const { buildParsedLearnerLookup, matchDbLearnerToParsed, matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const { importJoelOminoHeadStartGrade9 } = require("../src/services/joelOminoHeadStartImportService");
const { resyncEndTermToExistingBatch } = require("../src/services/joelOminoExamImportService");

const INST = 3;
const HS_BATCH = "26-27-02-HS-9-001";
const ET_BATCH = "26-27-01-ET-ALL-001";
const HS_JSON = path.join(__dirname, "data/joel-omino-parsed/headstart-g9-term2-2026.json");
const ET_JSON = path.join(__dirname, "data/joel-omino-parsed/end-term-2026-term1.json");

function loadEndTermParsed(reparse = false) {
  const jsonExists = fs.existsSync(ET_JSON);
  if (!reparse) {
    if (!jsonExists) throw new Error(`Missing ${ET_JSON}. Upload it or run with --reparse on a machine that has the PDFs.`);
    return JSON.parse(fs.readFileSync(ET_JSON, "utf8"));
  }

  console.log("[IMIS] Reparsing End Term PDFs…");
  return parseAllGradePdfs().then((parsed) => {
    const count = Number(parsed?.summary?.total_learners || 0);
    if (count > 0) {
      fs.mkdirSync(path.dirname(ET_JSON), { recursive: true });
      fs.writeFileSync(ET_JSON, JSON.stringify(parsed, null, 2));
      console.log(`[IMIS] Reparse OK — ${count} learners written to ${ET_JSON}`);
      return parsed;
    }
    if (jsonExists) {
      console.warn("[IMIS] Reparse returned 0 learners (PDF paths missing on this server). Using existing JSON instead.");
      return JSON.parse(fs.readFileSync(ET_JSON, "utf8"));
    }
    throw new Error("Reparse returned 0 learners and no end-term JSON fallback exists on this server.");
  });
}

function parsedLearnerCount(parsed) {
  return Object.values(parsed?.grades || {}).reduce((n, g) => n + (g?.learners?.length || 0), 0);
}

function rankNum(instRank) {
  const m = String(instRank || "").match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function joelTotalFromParsed(parsed, grade) {
  const marks = Object.fromEntries(
    Object.entries(parsed.subject_marks || {}).map(([k, v]) => [k, v === "X" ? "X" : Number(v)])
  );
  return buildJoelMeritRow(marks, grade || parsed.grade || `Grade ${parsed.grade_num || 9}`).grandTotal;
}

async function compareGrade(parsedLearners, reportRows, gradeLabel, dbLearners) {
  const lookup = buildParsedLearnerLookup(parsedLearners);
  const sysByKey = new Map(
    reportRows.map((r) => [`${r.stream}|${normalizeName(r.name)}`, r])
  );

  let matched = 0;
  let totalMismatch = 0;
  let positionMismatch = 0;
  let missingInSys = 0;
  let onlyInSys = 0;
  const issues = [];
  const matchedSysKeys = new Set();

  for (const p of parsedLearners) {
    const expected = joelTotalFromParsed(p, gradeLabel);
    let row = sysByKey.get(`${p.stream}|${normalizeName(p.full_name)}`);
    if (!row) {
      const dbHit = dbLearners.find((d) => {
        const m = matchDbLearnerToParsed(d, lookup);
        return m && normalizeName(m.full_name) === normalizeName(p.full_name);
      }) || matchParsedLearnerToDb(p, dbLearners);
      if (dbHit) {
        row = reportRows.find(
          (r) => normalizeName(r.name) === normalizeName(dbHit.full_name) && r.stream === dbHit.stream
        );
      }
    }
    if (!row) {
      missingInSys += 1;
      if (issues.length < 20) issues.push({ type: "missing", name: p.full_name, stream: p.stream, paperTotal: expected });
      continue;
    }
    matched += 1;
    matchedSysKeys.add(`${row.stream}|${normalizeName(row.name)}`);
    if (Number(row.total) !== expected) {
      totalMismatch += 1;
      if (issues.length < 20) {
        issues.push({
          type: "total", name: p.full_name, stream: p.stream,
          paperTotal: expected, systemTotal: row.total, rank: rankNum(row.instRank)
        });
      }
    }
    const paperPos = Number(p.position);
    const sysRank = rankNum(row.instRank);
    if (paperPos > 0 && sysRank > 0 && paperPos !== sysRank) {
      positionMismatch += 1;
      if (issues.length < 20) {
        issues.push({
          type: "position", name: p.full_name, stream: p.stream,
          paperPos, systemRank: sysRank, paperTotal: expected, systemTotal: row.total
        });
      }
    }
  }

  for (const r of reportRows) {
    const key = `${r.stream}|${normalizeName(r.name)}`;
    if (!matchedSysKeys.has(key)) {
      onlyInSys += 1;
      if (issues.length < 20) issues.push({ type: "extra", name: r.name, stream: r.stream, systemTotal: r.total });
    }
  }

  return {
    grade: gradeLabel,
    paperCount: parsedLearners.length,
    systemCount: reportRows.length,
    matched,
    totalMismatch,
    positionMismatch,
    missingInSys,
    onlyInSys,
    issues
  };
}

async function auditHeadStart(fix = false, reparse = false) {
  let parsed;
  if (reparse || !fs.existsSync(HS_JSON)) {
    console.log("[IMIS] Reparsing Head Start PDF…");
    parsed = await parseHeadStartPdf(9);
    fs.mkdirSync(path.dirname(HS_JSON), { recursive: true });
    fs.writeFileSync(HS_JSON, JSON.stringify(parsed, null, 2));
  } else {
    parsed = JSON.parse(fs.readFileSync(HS_JSON, "utf8"));
  }

  if (fix) {
    console.log("[IMIS] Resyncing Head Start batch…");
    const fixSummary = await importJoelOminoHeadStartGrade9(parsed, { resync_existing_batch: true });
    console.log(JSON.stringify(fixSummary, null, 2));
  }

  const learners = parsed.grades?.[9]?.learners || parsed.grades?.["9"]?.learners || [];
  const report = await buildInstitutionMeritReport(query, INST, {
    batch_number: HS_BATCH,
    exam_type: "Head Start",
    term: "Term 2",
    academic_year: "2026/2027",
    user: { full_name: "Reconcile", role: "HOI" }
  });
  const rows = report.fullMeritByGrade?.[0]?.rows || [];
  const dbLearners = await query(`SELECT id, full_name, stream FROM learners WHERE institution_id=? AND grade='Grade 9'`, [INST]);
  const result = await compareGrade(learners, rows, "Grade 9", dbLearners);
  return { mode: "Head Start G9", batch: HS_BATCH, ...result };
}

async function auditEndTerm(fix = false, reparse = false) {
  const parsed = await loadEndTermParsed(reparse);
  const learnerCount = parsedLearnerCount(parsed);
  if (!learnerCount) {
    throw new Error("End Term parsed data has 0 learners — aborting to avoid wiping batch marks.");
  }
  console.log(`[IMIS] End Term source: ${learnerCount} learners across grades`);

  if (fix) {
    console.log("[IMIS] Resyncing End Term batch…");
    const fixSummary = await resyncEndTermToExistingBatch(parsed);
    console.log(JSON.stringify(fixSummary, null, 2));
    if (!fixSummary.learners_resynced) {
      throw new Error("Resync wrote 0 learners — batch marks were not updated. Check JSON and batch 26-27-01-ET-ALL-001.");
    }
  }

  const report = await buildInstitutionMeritReport(query, INST, {
    batch_number: ET_BATCH,
    exam_type: "End Term",
    term: "Term 1",
    academic_year: "2026/2027",
    user: { full_name: "Reconcile", role: "HOI" }
  });

  const results = [];
  for (let g = 1; g <= 9; g += 1) {
    const learners = parsed.grades?.[g]?.learners || parsed.grades?.[String(g)]?.learners || [];
    const section = (report.fullMeritByGrade || []).find((s) => s.grade.includes(`GRADE ${g}`));
    const rows = section?.rows || [];
    const dbLearners = await query(`SELECT id, full_name, stream FROM learners WHERE institution_id=? AND grade=?`, [INST, `Grade ${g}`]);
    // eslint-disable-next-line no-await-in-loop
    results.push(await compareGrade(learners, rows, `Grade ${g}`, dbLearners));
  }
  return { mode: "End Term G1–G9", batch: ET_BATCH, grades: results };
}

function printTable(results) {
  const rows = Array.isArray(results) ? results : [results];
  console.log("\n| Grade | Paper | System | Matched | Total Δ | Pos Δ | Missing | Extra |");
  console.log("|-------|-------|--------|---------|---------|-------|---------|-------|");
  rows.forEach((r) => {
    console.log(`| ${r.grade || r.mode} | ${r.paperCount} | ${r.systemCount} | ${r.matched} | ${r.totalMismatch} | ${r.positionMismatch || 0} | ${r.missingInSys} | ${r.onlyInSys} |`);
    if (r.issues?.length) {
      console.log(`  Issues (${r.grade}):`);
      r.issues.slice(0, 8).forEach((i) => console.log(`    ${i.type}: ${i.name || i.stream} paper=${i.paperTotal ?? "—"} sys=${i.systemTotal ?? "—"}`));
    }
  });
}

async function main() {
  const mode = (process.argv[2] || "all").toLowerCase();
  const fix = process.argv.includes("--fix");
  const reparse = process.argv.includes("--reparse");

  const output = [];
  if (mode === "hs9" || mode === "headstart" || mode === "all") {
    output.push(await auditHeadStart(fix, reparse));
  }
  if (mode === "endterm" || mode === "et" || mode === "all") {
    const et = await auditEndTerm(fix, reparse);
    if (mode === "all") {
      printTable([output[0], ...et.grades]);
    } else {
      printTable(et.grades);
    }
    if (mode !== "all") {
      console.log("\nEnd Term summary:", JSON.stringify(et.grades.map((g) => ({
        grade: g.grade, paper: g.paperCount, system: g.systemCount, matched: g.matched, delta: g.totalMismatch
      })), null, 2));
    }
    process.exit(et.grades.some((g) => g.totalMismatch > 0 || g.missingInSys > 0) ? 1 : 0);
  }

  if (output[0]) {
    printTable(output);
    const r = output[0];
    process.exit(r.totalMismatch > 0 || r.missingInSys > 0 ? 1 : 0);
  }
}

main().catch((err) => {
  console.error("[IMIS] Reconcile failed:", err.message || err);
  process.exit(1);
});
