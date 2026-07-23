#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { buildInstitutionMeritReport } = require("../src/services/institutionMeritReportService");
const { buildJoelMeritRow } = require("../src/services/joelOminoLearningAreaGroups");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { buildParsedLearnerLookup, matchDbLearnerToParsed } = require("../src/services/joelOminoLearnerMatch");

const BATCH = "26-27-02-HS-9-001";

function rankNum(instRank) {
  const m = String(instRank || "").match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

(async () => {
  const json = JSON.parse(fs.readFileSync(path.join(__dirname, "data/joel-omino-parsed/headstart-g9-term2-2026.json"), "utf8"));
  const parsed = json.grades?.[9]?.learners || [];
  const lookup = buildParsedLearnerLookup(parsed);

  const report = await buildInstitutionMeritReport(query, 3, {
    batch_number: BATCH,
    exam_type: "Head Start",
    term: "Term 2",
    academic_year: "2026/2027",
    user: { full_name: "Verify", role: "HOI" }
  });
  const rows = report.fullMeritByGrade?.[0]?.rows || [];
  const byName = new Map(rows.map((r) => [`${r.stream}|${normalizeName(r.name)}`, r]));

  const dbLearners = await query(
    `SELECT id, full_name, stream FROM learners WHERE institution_id=3 AND grade='Grade 9'`
  );
  const dbById = new Map(dbLearners.map((l) => [l.id, l]));

  let matched = 0;
  let totalMismatch = 0;
  let rankMismatch = 0;
  const issues = [];

  for (const p of parsed) {
    const key = `${p.stream}|${normalizeName(p.full_name)}`;
    let row = byName.get(key);
    if (!row) {
      const dbHit = dbLearners.find((d) => {
        const m = matchDbLearnerToParsed(d, lookup);
        return m && normalizeName(m.full_name) === normalizeName(p.full_name);
      });
      if (dbHit) {
        row = rows.find((r) => normalizeName(r.name) === normalizeName(dbHit.full_name) && r.stream === dbHit.stream);
      }
    }
    if (!row) {
      issues.push({ type: "missing", name: p.full_name, stream: p.stream, parsedTotal: p.total });
      continue;
    }
    matched += 1;
    const joelTotal = buildJoelMeritRow(
      Object.fromEntries(Object.entries(p.subject_marks || {}).map(([k, v]) => [k, v === "X" ? "X" : Number(v)])),
      "Grade 9"
    ).grandTotal;
    const expectedTotal = joelTotal || Number(p.total) || 0;
    if (Number(row.total) !== expectedTotal) {
      totalMismatch += 1;
      issues.push({ type: "total", name: p.full_name, parsed: expectedTotal, system: row.total, rank: rankNum(row.instRank) });
    }
    const parsedPos = Number(p.position || 0);
    const sysRank = rankNum(row.instRank);
    if (parsedPos && sysRank && Math.abs(parsedPos - sysRank) > 3) {
      rankMismatch += 1;
      if (issues.length < 30) {
        issues.push({ type: "rank", name: p.full_name, parsedPos, sysRank, total: row.total });
      }
    }
  }

  console.log("Parsed learners:", parsed.length);
  console.log("Report rows:", rows.length);
  console.log("Matched to report:", matched);
  console.log("Total mismatches:", totalMismatch);
  console.log("Rank off by >3:", rankMismatch);
  console.log("\nDaniel:", rows.find((r) => /DANIEL PHILIP/i.test(r.name)));
  console.log("Standley:", rows.find((r) => /STANDLEY OCHIENG/i.test(r.name)));
  console.log("John Otieno:", rows.filter((r) => /JOHN OTIENO/i.test(r.name)));
  console.log("\nFirst issues:", issues.slice(0, 20));
  process.exit(totalMismatch > 0 ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
