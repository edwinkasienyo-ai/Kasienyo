#!/usr/bin/env node
"use strict";

/**
 * Grade/stream marks audit vs whole-school CSV.
 * Output: "Grade 9 Orange: 57 learners — 57 complete, 0 with gaps"
 *
 * Usage:
 *   node scripts/audit-grade-stream-marks-joel.js --batch 26-27-02-MT-ALL-001
 *   node scripts/audit-grade-stream-marks-joel.js --csv scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const {
  coalesceMarksMapAliases,
  reconcileJoelCompositeMarksInMap,
  buildJoelMeritRow,
  getColumnGroups
} = require("../src/services/joelOminoLearningAreaGroups");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}

const BATCH_NO = arg("--batch") || "26-27-02-MT-ALL-001";
const DEFAULT_CSV = path.join(__dirname, "data", "whole-school-marks-26-27-02-MT-ALL-001.csv");
const CSV_PATH = arg("--csv") || DEFAULT_CSV;

const {
  readCsvRows,
  buildExpectedMarks,
  resolveLearner,
  loadLearnerIndex,
  gradeNum
} = require("./reconcile-csv-marks-joel.js");

function markFromRow(r) {
  const code = String(r.special_code || "").toUpperCase();
  if (code === "X" || code === "Y") return code;
  if (r.marks != null && r.marks !== "") {
    const n = Number(r.marks);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

function dbMarkMap(rows) {
  const out = new Map();
  for (const r of rows) {
    const v = markFromRow(r);
    if (v != null) out.set(r.learning_area, v);
  }
  return out;
}

function compareExpected(dbMap, expected, entryLa) {
  const exp = expected.get(entryLa);
  if (exp == null) return null;
  const cur = dbMap.get(entryLa);
  if (exp === "X") return cur === "X" ? null : { entryLa, csv: "X", db: cur == null ? "—" : cur };
  if (typeof exp === "number") {
    if (typeof cur === "number" && Math.abs(cur - exp) < 0.05) return null;
    return { entryLa, csv: exp, db: cur == null ? "—" : cur };
  }
  return null;
}

function isMissingDisplay(v) {
  return v == null || v === "" || v === "—" || v === "-" || v === "X" || v === "Y";
}

function meritValueMatchesExpected(meritVal, expectedVal) {
  if (expectedVal === "X") return meritVal === "X" || meritVal === "Y";
  if (typeof expectedVal === "number") {
    if (typeof meritVal === "number" && Math.abs(meritVal - expectedVal) < 0.05) return true;
    return false;
  }
  return false;
}

function meritGapsFromExpected(csvExpected, joelRow, grade) {
  const gaps = [];
  const groups = getColumnGroups(grade);
  for (const cell of joelRow.cells || []) {
    if (!isMissingDisplay(cell.value)) continue;
    const group = groups.find((g) => g.label === cell.groupLabel);
    if (group && !group.single) {
      const totalComp = (group.components || []).find((c) => c.total);
      if (totalComp && cell.label !== totalComp.label) {
        const totalCell = (joelRow.cells || []).find(
          (c) => c.groupLabel === cell.groupLabel && c.label === totalComp.label
        );
        if (totalCell && !isMissingDisplay(totalCell.value)) continue;
        const totalAliases = [...(totalComp.subjects || []), totalComp.entryLa].filter(Boolean);
        if (totalAliases.some((la) => csvExpected.has(la))) continue;
      }
    }
    let expectedVal = null;
    if (group?.single) {
      for (const [la, val] of csvExpected.entries()) {
        if ((group.subjects || []).includes(la) || la === group.parentLa) {
          if (typeof val === "number" || val === "X") { expectedVal = val; break; }
        }
      }
    } else {
      const comp = (group?.components || []).find((c) => c.label === cell.label);
      if (comp) {
        const aliases = [...(comp.subjects || []), comp.entryLa].filter(Boolean);
        for (const la of aliases) {
          if (csvExpected.has(la)) { expectedVal = csvExpected.get(la); break; }
        }
      }
    }
    if (expectedVal != null && !meritValueMatchesExpected(cell.value, expectedVal)) {
      gaps.push({ cell: cell.label, group: cell.groupLabel, csv: expectedVal, merit: cell.value ?? "—" });
    }
  }
  return gaps;
}

async function main() {
  console.log(`[IMIS] Grade/stream marks audit — batch ${BATCH_NO}`);
  console.log(`[IMIS] CSV: ${CSV_PATH}`);

  const batchRows = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, BATCH_NO]
  );
  if (!batchRows.length) {
    console.error("[IMIS] Batch not found.");
    process.exit(1);
  }
  const batchId = Number(batchRows[0].id);

  const csvRows = readCsvRows(CSV_PATH);
  const learnerIndex = await loadLearnerIndex(JOEL_INST);

  const byStream = {};
  let notFound = 0;
  const gapLearners = [];
  const notFoundList = [];

  for (const row of csvRows) {
    const learner = resolveLearner(row, learnerIndex);
    const gk = row.grade;
    const sk = row.stream || "(no stream)";
    byStream[gk] = byStream[gk] || {};
    byStream[gk][sk] = byStream[gk][sk] || { total: 0, complete: 0, gaps: [] };

    if (!learner) {
      notFound += 1;
      notFoundList.push({ grade: gk, stream: sk, name: row.name, admission: row.admission });
      continue;
    }

    const { expected } = buildExpectedMarks(row);
    if (!expected.size) {
      byStream[gk][sk].total += 1;
      byStream[gk][sk].complete += 1;
      continue;
    }

    byStream[gk][sk].total += 1;

    const emrRows = await query(
      `SELECT learning_area, marks, special_code FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [JOEL_INST, batchId, learner.id]
    ).catch(() => []);

    const entryMap = dbMarkMap(emrRows);
    const marksObj = {};
    entryMap.forEach((v, la) => { marksObj[la] = v; });
    const reconciled = reconcileJoelCompositeMarksInMap(coalesceMarksMapAliases(marksObj, row.grade), row.grade);
    const joelRow = buildJoelMeritRow(reconciled, row.grade, getColumnGroups(row.grade));

    const entryMismatches = [];
    for (const [la] of expected.entries()) {
      const m = compareExpected(entryMap, expected, la);
      if (m) entryMismatches.push(m);
    }
    const meritGaps = meritGapsFromExpected(expected, joelRow, row.grade);

    if (!entryMismatches.length && !meritGaps.length) {
      byStream[gk][sk].complete += 1;
    } else {
      const item = {
        learner_id: learner.id,
        name: learner.full_name || row.name,
        admission: row.admission,
        entry_mismatches: entryMismatches,
        merit_gaps: meritGaps
      };
      byStream[gk][sk].gaps.push(item);
      gapLearners.push({ grade: gk, stream: sk, ...item });
    }
  }

  console.log("\n================ GRADE / STREAM SUMMARY ================\n");
  let grandTotal = 0;
  let grandComplete = 0;

  Object.keys(byStream)
    .sort((a, b) => (gradeNum(b) || 0) - (gradeNum(a) || 0))
    .forEach((gk) => {
      console.log(`================ ${gk} ================`);
      Object.keys(byStream[gk]).sort().forEach((sk) => {
        const s = byStream[gk][sk];
        grandTotal += s.total;
        grandComplete += s.complete;
        const gapCount = s.gaps.length;
        const status = gapCount === 0 ? "ALL MARKS COMPLETE" : `${gapCount} learner(s) with gaps`;
        console.log(`  ${gk} ${sk}: ${s.total} learners — ${s.complete} complete, ${gapCount} gaps — ${status}`);
      });
      console.log("");
    });

  console.log("================ OVERALL ================");
  console.log(`CSV learners matched: ${grandTotal} / ${grandTotal + notFound}`);
  console.log(`Complete (entry + merit vs CSV): ${grandComplete}`);
  console.log(`With gaps: ${gapLearners.length}`);
  console.log(`CSV not found in DB: ${notFound}`);

  if (notFoundList.length) {
    console.log("\n--- CSV not matched (first 15) ---");
    notFoundList.slice(0, 15).forEach((r) => console.log(`  ${r.grade} ${r.stream} ${r.name} (${r.admission})`));
  }

  if (gapLearners.length) {
    console.log("\n--- Sample gaps (first 20 learners) ---");
    gapLearners.slice(0, 20).forEach((g) => {
      const parts = [];
      (g.entry_mismatches || []).forEach((m) => parts.push(`${m.entryLa}: csv=${m.csv} db=${m.db}`));
      (g.merit_gaps || []).forEach((m) => parts.push(`${m.group}/${m.cell}: csv=${m.csv} merit=${m.merit ?? "—"}`));
      console.log(`  ${g.grade} ${g.stream} ${g.name}: ${parts.join("; ")}`);
    });
  }

  const outPath = path.join(__dirname, "data", `grade-stream-audit-${BATCH_NO}.json`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({
    batch: BATCH_NO,
    batch_id: batchId,
    summary: { matched: grandTotal, complete: grandComplete, with_gaps: gapLearners.length, csv_not_found: notFound },
    by_stream: byStream,
    not_found: notFoundList,
    gap_learners: gapLearners
  }, null, 2));
  console.log(`\n[IMIS] Full report: ${outPath}`);

  process.exit(gapLearners.length > 0 || notFound > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("[IMIS] Audit failed:", err.message || err);
  process.exit(1);
});
