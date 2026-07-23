#!/usr/bin/env node
"use strict";

/**
 * Merit-list missing-marks AUDIT — uses the SAME pipeline as the UI:
 *   exam_marks_records → coalesce → reconcile → buildJoelMeritRow
 *
 * Lists every cell showing — / X / Y where a numeric mark exists in entry or
 * moderation, grouped per grade → stream → learner → learning area.
 * READ-ONLY.
 *
 * Usage:
 *   node scripts/audit-merit-missing-marks-joel.js --batch 26-27-02-MT-ALL-001
 *   node scripts/audit-merit-missing-marks-joel.js --batch 26-27-02-MT-ALL-001 --grade 6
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
function arg(name) { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; }
const BATCH_NO = arg("--batch") || "26-27-02-MT-ALL-001";
const GRADE_FILTER = arg("--grade");
const GRADES_ARG = arg("--grades");
const TARGET_GRADES = GRADES_ARG
  ? GRADES_ARG.split(/[,;\s]+/).map((g) => Number(String(g).replace(/\D/g, ""))).filter(Boolean)
  : null;

function gradeNum(g) { const m = String(g || "").match(/(\d+)/); return m ? Number(m[1]) : null; }
function gradeAllowed(gN) {
  if (GRADE_FILTER && String(gN) !== String(gradeNum(GRADE_FILTER))) return false;
  if (TARGET_GRADES?.length && !TARGET_GRADES.includes(gN)) return false;
  return true;
}
function norm(s) { return String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, ""); }

function baseSubject(label) {
  const n = norm(label);
  if (/kiswahili|lugha|kusoma|insha|jumla|ksl/.test(n)) return "kiswahili";
  if (/english|grammar|reading|composition|literacy|litt|literature/.test(n)) return "english";
  if (/math/.test(n)) return "maths";
  if (/integratedscience|scienceandtech|scitech|^ints|^sci|science/.test(n)) return "science";
  if (/social|^sst|cas/.test(n)) return "sst";
  if (/^cre|^ire|^hre|religious|^re$/.test(n)) return "re";
  if (/agric/.test(n)) return "agriculture";
  if (/creative|art/.test(n)) return "creative";
  if (/pretech|pretechnical/.test(n)) return "pretech";
  return n;
}

function isMissingDisplay(v) {
  return v == null || v === "" || v === "—" || v === "-" || v === "X" || v === "Y";
}

function markFromRow(r) {
  const code = String(r.special_code || "").toUpperCase();
  if (code === "X" || code === "Y") return code;
  if (r.marks != null && r.marks !== "") {
    const n = Number(r.marks);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

function markFromModSub(sub) {
  if (sub == null) return null;
  const code = String(sub.special_code || "").toUpperCase();
  if (code === "X" || code === "Y") return code;
  const raw = sub.marks != null && sub.marks !== "" ? sub.marks : sub.display;
  const n = Number(raw);
  return Number.isNaN(n) ? null : n;
}

function bestMarkMapFromRows(rows) {
  const out = new Map();
  for (const r of rows) {
    const la = r.learning_area;
    if (!la) continue;
    const val = markFromRow(r);
    if (val == null) continue;
    const prev = out.get(la);
    if (prev == null) { out.set(la, val); continue; }
    if (typeof val === "number") out.set(la, val);
    else if (typeof prev !== "number") out.set(la, val);
  }
  return out;
}

function numericPool(entryMap, modMap) {
  const pool = [];
  const add = (label, val, src) => {
    if (typeof val !== "number" || Number.isNaN(val)) return;
    pool.push({ label, val, base: baseSubject(label), src });
  };
  entryMap.forEach((val, label) => add(label, val, "entry"));
  modMap.forEach((val, label) => add(label, val, "moderation"));
  return pool;
}

function findNumericForCell(cell, pool, grade) {
  const compNorm = norm(cell.label);
  const parentNorm = norm(cell.groupLabel || "");
  let hit = pool.find((p) => norm(p.label) === compNorm);
  if (hit) return hit;
  hit = pool.find((p) => norm(p.label) === parentNorm);
  if (hit) return hit;
  const groups = getColumnGroups(grade);
  const group = groups.find((g) => g.label === cell.groupLabel || g.parentLa === cell.groupLabel);
  if (group?.single) {
    hit = pool.find((p) => p.base === baseSubject(group.parentLa));
    if (hit) return hit;
  }
  if (group && !group.single) {
    const comp = (group.components || []).find((c) => c.label === cell.label);
    if (comp?.total) {
      hit = pool.find((p) => {
        const n = norm(p.label);
        return (comp.subjects || []).some((s) => norm(s) === n) || norm(comp.entryLa) === n;
      });
      if (hit) return hit;
      hit = pool.find((p) => p.base === baseSubject(group.parentLa));
      if (hit) return hit;
    }
    if (comp && !comp.total) {
      hit = pool.find((p) => (comp.subjects || []).some((s) => norm(s) === norm(p.label)));
      if (hit) return hit;
    }
  }
  return pool.find((p) => p.base === baseSubject(cell.label));
}

async function main() {
  console.log(`[IMIS] Merit missing-marks AUDIT (UI pipeline) — batch ${BATCH_NO}${GRADE_FILTER ? ` grade ${GRADE_FILTER}` : ""} (READ-ONLY)`);

  const batchRows = await query(
    `SELECT id, batch_number, grade FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, BATCH_NO]
  );
  if (!batchRows.length) { console.error("[IMIS] Batch not found."); process.exit(1); }
  const batchId = Number(batchRows[0].id);

  const learners = await query(
    `SELECT id, full_name, grade, form_name, stream FROM learners WHERE institution_id=?`, [JOEL_INST]
  );
  const meta = new Map(learners.map((l) => [Number(l.id), l]));

  const emrAll = await query(
    `SELECT learner_id, learning_area, marks, special_code FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? ORDER BY updated_at DESC`,
    [JOEL_INST, batchId]
  ).catch(() => []);

  const emrByLearner = new Map();
  emrAll.forEach((r) => {
    const lid = Number(r.learner_id);
    if (!emrByLearner.has(lid)) emrByLearner.set(lid, []);
    emrByLearner.get(lid).push(r);
  });

  const modRows = await query(
    `SELECT marks_json FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [JOEL_INST, batchId]
  ).catch(() => []);
  const modByLearner = new Map();
  if (modRows[0]?.marks_json) {
    let json = modRows[0].marks_json;
    if (typeof json === "string") { try { json = JSON.parse(json); } catch { json = null; } }
    (json?.learners || []).forEach((l) => {
      const m = new Map();
      Object.entries(l.subjects || {}).forEach(([la, sub]) => {
        const v = markFromModSub(sub);
        if (v != null) m.set(la, v);
      });
      modByLearner.set(Number(l.learner_id), m);
    });
  }

  const learnerIds = new Set([...emrByLearner.keys(), ...modByLearner.keys()]);
  const gradeCounts = {};
  learnerIds.forEach((lid) => {
    const g = meta.get(lid)?.grade || meta.get(lid)?.form_name || "?";
    gradeCounts[g] = (gradeCounts[g] || 0) + 1;
  });
  console.log(`[IMIS] Learners with batch marks/moderation: ${learnerIds.size}`);
  console.log(`[IMIS] By grade:`, JSON.stringify(gradeCounts));

  const report = {};
  const allGapsReport = {};
  const laCounts = {};
  let learnersWithFix = 0;
  let learnersWithAnyGap = 0;
  let totalFixable = 0;
  let totalGaps = 0;

  for (const lid of learnerIds) {
    const m = meta.get(lid);
    if (!m) continue;
    const grade = m.grade || m.form_name || "Grade 7";
    const gN = gradeNum(grade);
    if (!gradeAllowed(gN)) continue;

    const entryMap = bestMarkMapFromRows(emrByLearner.get(lid) || []);
    const modMap = modByLearner.get(lid) || new Map();
    const marksObj = {};
    entryMap.forEach((v, la) => { marksObj[la] = v; });
    modMap.forEach((v, la) => {
      if (typeof v === "number" && (marksObj[la] == null || marksObj[la] === "X" || marksObj[la] === "Y")) {
        marksObj[la] = v;
      }
    });

    const reconciled = reconcileJoelCompositeMarksInMap(coalesceMarksMapAliases(marksObj, grade), grade);
    const joelRow = buildJoelMeritRow(reconciled, grade);
    const pool = numericPool(entryMap, modMap);
    const missing = [];
    const allGaps = [];

    for (const cell of joelRow.cells) {
      if (!isMissingDisplay(cell.value)) continue;
      totalGaps += 1;
      const hit = findNumericForCell(cell, pool, grade);
      const gap = {
        la: cell.label,
        group: cell.groupLabel,
        merit_shows: cell.value == null ? "—" : cell.value,
        fixable: Boolean(hit),
        available: hit?.val ?? null,
        source: hit?.src ?? null,
        matched_label: hit?.label ?? null
      };
      allGaps.push(gap);
      if (!hit) continue;
      missing.push(gap);
      const gk = `Grade ${gN}`;
      laCounts[gk] = laCounts[gk] || {};
      laCounts[gk][cell.label] = (laCounts[gk][cell.label] || 0) + 1;
      totalFixable += 1;
    }

    const gk = `Grade ${gN}`;
    const stream = m.stream || "(no stream)";
    if (allGaps.length) {
      learnersWithAnyGap += 1;
      allGapsReport[gk] = allGapsReport[gk] || {};
      allGapsReport[gk][stream] = allGapsReport[gk][stream] || [];
      allGapsReport[gk][stream].push({ learner_id: lid, name: m.full_name, gaps: allGaps });
    }
    if (missing.length) {
      learnersWithFix += 1;
      report[gk] = report[gk] || {};
      report[gk][stream] = report[gk][stream] || [];
      report[gk][stream].push({ learner_id: lid, name: m.full_name, missing });
    }
  }

  Object.keys(allGapsReport).sort((a, b) => (gradeNum(b) || 0) - (gradeNum(a) || 0)).forEach((gk) => {
    console.log(`\n================ ${gk} — ALL GAPS ================`);
    Object.keys(allGapsReport[gk]).sort().forEach((st) => {
      const rows = allGapsReport[gk][st];
      console.log(`\n  --- Stream: ${st} (${rows.length} learner(s)) ---`);
      rows.forEach((r) => {
        const items = r.gaps.map((x) =>
          x.fixable
            ? `${x.group}/${x.la}='${x.merit_shows}' -> ${x.available} (${x.source}/${x.matched_label})`
            : `${x.group}/${x.la}='${x.merit_shows}' (NO SOURCE)`
        ).join("; ");
        console.log(`    ${r.name}: ${items}`);
      });
    });
  });

  console.log(`\n================ SUMMARY ================`);
  console.log(`Learners with any gap (-/X/Y): ${learnersWithAnyGap}`);
  console.log(`Total gap cells: ${totalGaps}`);
  console.log(`Learners with restorable gaps: ${learnersWithFix}`);
  console.log(`Total restorable cells: ${totalFixable}`);
  Object.keys(laCounts).sort((a, b) => (gradeNum(b) || 0) - (gradeNum(a) || 0)).forEach((gk) => {
    const parts = Object.entries(laCounts[gk]).sort((a, b) => b[1] - a[1]).map(([la, c]) => `${la}:${c}`).join(", ");
    console.log(`  ${gk}: ${parts}`);
  });

  const outPath = path.join(__dirname, "data", "merit-missing-marks-audit.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({ batch: BATCH_NO, batch_id: batchId, learnersWithAnyGap, totalGaps, learnersWithFix, totalFixable, laCounts, gradeCounts, allGapsReport, report }, null, 2));
  console.log(`\n[IMIS] Full audit JSON: ${outPath}`);
  console.log("[IMIS] READ-ONLY — run vps-fix-merit-missing.sh apply to restore.");
  process.exit(0);
}

main().catch((err) => { console.error("[IMIS] Audit failed:", err.message || err); process.exit(1); });
