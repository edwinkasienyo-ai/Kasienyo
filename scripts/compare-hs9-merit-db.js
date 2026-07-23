#!/usr/bin/env node
"use strict";

require("dotenv").config();
const fs = require("fs");
const pdf = require("pdf-parse");
const { query } = require("../src/config/db");
const { buildInstitutionMeritReport } = require("../src/services/institutionMeritReportService");
const { buildJoelMeritRow, fillAbsentSubjects } = require("../src/services/joelOminoLearningAreaGroups");
const { normalizeName, STREAM_MAP } = require("../src/services/joelOminoPdfParser");
const { matchDbLearnerToParsed, buildParsedLearnerLookup, nameKeys } = require("../src/services/joelOminoLearnerMatch");

const REFERENCE = process.argv[2] || "C:/Users/PSC-0013/Downloads/GRADE NINE HEADSTART TERM 2 2026 (1).pdf";
const BATCH = "26-27-02-HS-9-001";
const INST = 3;
const SUBJECT_COUNT = 13;

function parseStreamLetter(ch) {
  return STREAM_MAP[ch] || "Blue";
}

function parseInlineRow(line) {
  const m = line.match(/^([BYOV])([A-Z][A-Z\s\-'\.]+?)(\d{4,})$/);
  if (!m) return null;
  const stream = parseStreamLetter(m[1]);
  const name = m[2].trim();
  const digits = m[3];
  const subjects = [
    "English Grammar", "English Composition", "English Literature",
    "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
    "Mathematics", "Integrated Science", "Agriculture", "Social Studies",
    "CRE", "Creative Arts", "Pre-Technical Studies"
  ];

  for (const posDigits of [1, 2, 3]) {
    for (const totalDigits of [3, 2, 0]) {
      const minLen = SUBJECT_COUNT * 2 + posDigits + totalDigits;
      if (digits.length < minLen) continue;
      const pos = Number.parseInt(digits.slice(-posDigits), 10);
      if (!Number.isFinite(pos) || pos < 1 || pos > 400) continue;
      let rest = digits.slice(0, -posDigits);
      let paperTotal = null;
      if (totalDigits > 0) {
        paperTotal = Number.parseInt(rest.slice(-totalDigits), 10);
        rest = rest.slice(0, -totalDigits);
      }
      if (rest.length < SUBJECT_COUNT * 2) continue;
      const marksStr = rest.slice(0, SUBJECT_COUNT * 2);
      const marks = [];
      for (let i = 0; i < marksStr.length; i += 2) {
        marks.push(Number.parseInt(marksStr.slice(i, i + 2), 10));
      }
      if (marks.some((v) => Number.isNaN(v) || v < 0 || v > 100)) continue;
      const subject_marks = {};
      subjects.forEach((s, i) => { subject_marks[s] = marks[i]; });
      const filled = fillAbsentSubjects(subject_marks, "Grade 9", "X");
      const joel = buildJoelMeritRow(filled, "Grade 9");
      const rawSum = marks.reduce((a, b) => a + b, 0);
      if (totalDigits > 0 && paperTotal != null && Math.abs(paperTotal - joel.grandTotal) > 25 && Math.abs(paperTotal - rawSum) > 25) {
        continue;
      }
      const resolvedTotal = totalDigits > 0 && paperTotal != null ? paperTotal : joel.grandTotal;
      return {
        stream,
        full_name: normalizeName(name),
        subject_marks: filled,
        streamPos: pos,
        paperTotal: resolvedTotal,
        joelTotal: joel.grandTotal,
        rawSum
      };
    }
  }
  return null;
}

function rankRows(rows, keyFn) {
  const sorted = [...rows].sort((a, b) => {
    const diff = keyFn(b) - keyFn(a);
    if (diff) return diff;
    return a.full_name.localeCompare(b.full_name);
  });
  let rank = 1;
  return sorted.map((r, i) => {
    if (i > 0 && keyFn(r) !== keyFn(sorted[i - 1])) rank = i + 1;
    return { ...r, instRank: rank };
  });
}

async function parseReferencePdf(filePath) {
  const text = (await pdf(fs.readFileSync(filePath))).text;
  const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const map = new Map();
  for (const line of lines) {
    const row = parseInlineRow(line);
    if (!row) continue;
    const key = `${row.stream}|${row.full_name}`;
    if (!map.has(key) || row.joelTotal > (map.get(key).joelTotal || 0)) {
      map.set(key, row);
    }
  }
  return rankRows([...map.values()], (r) => r.joelTotal);
}

function normalizeCompareName(name) {
  return normalizeName(name).replace(/\bSTANDLEY\b/g, "STANLEY").replace(/\s+/g, " ");
}

function findSystemMatch(ref, sysRows) {
  const normRef = normalizeCompareName(ref.full_name);
  const exact = sysRows.find((s) => s.stream === ref.stream && normalizeCompareName(s.full_name) === normRef);
  if (exact) return exact;
  const lookup = buildParsedLearnerLookup([{ stream: ref.stream, full_name: ref.full_name }]);
  for (const sys of sysRows) {
    if (sys.stream !== ref.stream) continue;
    const hit = matchDbLearnerToParsed({ stream: sys.stream, full_name: sys.full_name }, lookup);
    if (hit && normalizeCompareName(hit.full_name) === normRef) return sys;
  }
  return null;
}

(async () => {
  if (!fs.existsSync(REFERENCE)) {
    console.error("Reference PDF not found:", REFERENCE);
    process.exit(1);
  }

  const refRows = await parseReferencePdf(REFERENCE);
  console.log("Reference learners parsed:", refRows.length);
  console.log("Reference top 5:", refRows.slice(0, 5).map((r) => ({
    rank: r.instRank, name: r.full_name, stream: r.stream, joelTotal: r.joelTotal, paperTotal: r.paperTotal
  })));

  const report = await buildInstitutionMeritReport(query, INST, {
    batch_number: BATCH,
    exam_type: "Head Start",
    term: "Term 2",
    academic_year: "2026/2027",
    user: { full_name: "Compare", role: "HOI" }
  });
  if (report.error) {
    console.error("Report error:", report.error);
    process.exit(1);
  }

  const sysRows = (report.fullMeritByGrade?.[0]?.rows || []).map((r, i) => ({
    instRank: Number(String(r.instRank || "").replace(/\D/g, "")) || i + 1,
    full_name: normalizeCompareName(r.name),
    stream: String(r.stream || ""),
    joelTotal: Number(r.total),
    adm: r.adm
  }));

  console.log("\nSystem learners:", sysRows.length);
  console.log("System top 5:", sysRows.slice(0, 5).map((r) => ({
    rank: r.instRank, name: r.full_name, stream: r.stream, joelTotal: r.joelTotal, adm: r.adm
  })));

  const refByKey = new Map(refRows.map((r) => [`${r.stream}|${r.full_name}`, r]));
  const matchedSys = new Set();

  let rankMatch = 0;
  let totalMatch = 0;
  let nameOnlyInRef = 0;
  let nameOnlyInSys = 0;
  let rankMismatch = 0;
  let totalMismatch = 0;
  const examples = [];

  for (const ref of refRows) {
    const sys = findSystemMatch(ref, sysRows);
    if (!sys) {
      nameOnlyInRef += 1;
      if (examples.length < 15) examples.push({ issue: "only_in_ref", name: ref.full_name, stream: ref.stream, refRank: ref.instRank });
      continue;
    }
    matchedSys.add(`${sys.stream}|${sys.full_name}`);
    if (ref.instRank === sys.instRank) rankMatch += 1;
    else {
      rankMismatch += 1;
      if (examples.length < 20 && Math.abs(ref.instRank - sys.instRank) > 1) {
        examples.push({
          issue: "rank_mismatch", name: ref.full_name, sysName: sys.full_name, stream: ref.stream,
          refRank: ref.instRank, sysRank: sys.instRank,
          refTotal: ref.joelTotal, sysTotal: sys.joelTotal
        });
      }
    }
    if (Math.abs(ref.joelTotal - sys.joelTotal) <= 1) totalMatch += 1;
    else {
      totalMismatch += 1;
      if (examples.length < 20) examples.push({
        issue: "total_mismatch", name: ref.full_name, sysName: sys.full_name, stream: ref.stream,
        refTotal: ref.joelTotal, sysTotal: sys.joelTotal
      });
    }
  }

  for (const sys of sysRows) {
    if (!matchedSys.has(`${sys.stream}|${sys.full_name}`)) {
      nameOnlyInSys += 1;
      if (examples.length < 20) examples.push({ issue: "only_in_sys", name: sys.full_name, stream: sys.stream, sysRank: sys.instRank, adm: sys.adm });
    }
  }

  console.log("\n=== COMPARISON SUMMARY ===");
  console.log("Rank matched:", rankMatch, "/", refRows.length);
  console.log("Rank mismatched:", rankMismatch);
  console.log("Total matched (±1):", totalMatch, "/", refRows.length);
  console.log("Total mismatched:", totalMismatch);
  console.log("Only in reference:", nameOnlyInRef);
  console.log("Only in system:", nameOnlyInSys);
  console.log("\nExamples:");
  examples.forEach((e) => console.log(JSON.stringify(e)));

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
