#!/usr/bin/env node
"use strict";

/**
 * Restore merit-list gaps (- / X / Y) — same pipeline as UI:
 *   exam_marks_records → coalesce → reconcile → buildJoelMeritRow
 *
 * Phases:
 *   1. Sync every numeric mark from moderation snapshot → exam_marks_records
 *   2. Delete X/Y rows when a numeric mark exists for same LA or group
 *   3. Fill component cells from totals (Lugha/Insha from Jumla, GRM/COMP from TOT, etc.)
 *   4. (optional --allow-absent-x) Write X only when CSV/source truly absent — OFF by default
 *   5. Full moderation + merit rebuild + cache clear
 *   6. Post-verify — lists any remaining gaps per grade → stream → learner
 *
 * Usage:
 *   node scripts/fix-merit-missing-marks-joel.js --batch 26-27-02-MT-ALL-001 --dry-run
 *   node scripts/fix-merit-missing-marks-joel.js --batch 26-27-02-MT-ALL-001 --grades 1,2,3,5,7,8,9
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const cacheService = require("../src/services/cacheService");
const {
  coalesceMarksMapAliases,
  reconcileJoelCompositeMarksInMap,
  buildJoelMeritRow,
  getColumnGroups
} = require("../src/services/joelOminoLearningAreaGroups");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
function arg(name) { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; }
const BATCH_NO = arg("--batch") || "26-27-02-MT-ALL-001";
const GRADE_FILTER = arg("--grade");
const GRADES_ARG = arg("--grades");
const TARGET_GRADES = GRADES_ARG
  ? GRADES_ARG.split(/[,;\s]+/).map((g) => Number(String(g).replace(/\D/g, ""))).filter(Boolean)
  : null;
const DRY_RUN = process.argv.includes("--dry-run");
const ALLOW_ABSENT_X = process.argv.includes("--allow-absent-x");

function gradeNum(g) { const m = String(g || "").match(/(\d+)/); return m ? Number(m[1]) : null; }
function norm(s) { return String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, ""); }
function gradeAllowed(gN) {
  if (GRADE_FILTER && String(gN) !== String(gradeNum(GRADE_FILTER))) return false;
  if (TARGET_GRADES?.length && !TARGET_GRADES.includes(gN)) return false;
  return true;
}

function baseSubject(label) {
  const n = norm(label);
  if (/kiswahili|lugha|kusoma|insha|jumla|ksl|kisact/.test(n)) return "kiswahili";
  if (/english|grammar|reading|composition|literacy|litt|literature/.test(n)) return "english";
  if (/math/.test(n)) return "maths";
  if (/integratedscience|scienceandtech|scitech|^ints|^sci|science/.test(n)) return "science";
  if (/social|^sst|cas/.test(n)) return "sst";
  if (/^cre|^ire|^hre|religious|^re$/.test(n)) return "re";
  if (/agric/.test(n)) return "agriculture";
  if (/creative|art/.test(n)) return "creative";
  if (/pretech|pretechnical/.test(n)) return "pretech";
  if (/ila|integratedlearning/.test(n)) return "ila";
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

function allGroupAliases(grade) {
  const aliases = new Set();
  getColumnGroups(grade).forEach((group) => {
    (group.subjects || []).forEach((s) => aliases.add(s));
    if (group.parentLa) aliases.add(group.parentLa);
    if (group.entryLabel) aliases.add(group.entryLabel);
    (group.components || []).forEach((comp) => {
      (comp.subjects || []).forEach((s) => aliases.add(s));
      if (comp.entryLa) aliases.add(comp.entryLa);
      if (comp.label) aliases.add(comp.label);
    });
  });
  return [...aliases];
}

function numericPool(entryMap, modMap) {
  const pool = [];
  const seen = new Set();
  const add = (label, val, src) => {
    if (typeof val !== "number" || Number.isNaN(val)) return;
    const k = norm(label);
    if (seen.has(k)) return;
    seen.add(k);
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
    for (const alias of group.subjects || []) {
      hit = pool.find((p) => norm(p.label) === norm(alias));
      if (hit) return hit;
    }
  }
  if (group && !group.single) {
    const comp = (group.components || []).find((c) => c.label === cell.label);
    const totalComp = (group.components || []).find((c) => c.total);
    if (comp?.total || (totalComp && norm(cell.label) === norm(totalComp.label))) {
      for (const alias of [...(comp?.subjects || []), comp?.entryLa, totalComp?.entryLa, group.parentLa, group.entryLabel].filter(Boolean)) {
        hit = pool.find((p) => norm(p.label) === norm(alias));
        if (hit) return hit;
      }
      hit = pool.find((p) => p.base === baseSubject(group.parentLa));
      if (hit) return hit;
    }
    if (comp && !comp.total) {
      for (const alias of comp.subjects || []) {
        hit = pool.find((p) => norm(p.label) === norm(alias));
        if (hit) return hit;
      }
      if (totalComp) {
        for (const alias of [...(totalComp.subjects || []), totalComp.entryLa].filter(Boolean)) {
          hit = pool.find((p) => norm(p.label) === norm(alias));
          if (hit) return hit;
        }
      }
    }
  }
  return pool.find((p) => p.base === baseSubject(cell.label));
}

function writesForCell(cell, hit, grade) {
  const writes = [];
  const seen = new Set();
  const add = (la, marks) => {
    if (!la || marks == null || typeof marks !== "number") return;
    const k = norm(la);
    if (seen.has(k)) return;
    seen.add(k);
    writes.push({ la, marks });
  };

  const groups = getColumnGroups(grade);
  const group = groups.find((g) => g.label === cell.groupLabel);
  if (group && !group.single) {
    const comp = (group.components || []).find((c) => c.label === cell.label);
    const totalComp = (group.components || []).find((c) => c.total);
    if (comp?.total || (totalComp && norm(cell.label) === norm(totalComp.label))) {
      add(comp?.entryLa || totalComp?.entryLa, hit.val);
      (comp?.subjects || totalComp?.subjects || []).forEach((s) => add(s, hit.val));
      return writes;
    }
    if (comp && !comp.total) {
      add(comp.entryLa || (comp.subjects || [])[0], hit.val);
      (comp.subjects || []).forEach((s) => add(s, hit.val));
      return writes;
    }
  }

  add(hit.label, hit.val);
  if (group?.single) {
    add(group.parentLa, hit.val);
    (group.subjects || []).forEach((s) => add(s, hit.val));
  }
  return writes;
}

function absentLaTargetsForCell(cell, grade) {
  const out = [];
  const seen = new Set();
  const add = (la) => {
    if (!la) return;
    const k = norm(la);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(la);
  };
  const groups = getColumnGroups(grade);
  const group = groups.find((g) => g.label === cell.groupLabel);
  if (group && !group.single) {
    const comp = (group.components || []).find((c) => c.label === cell.label);
    if (comp) {
      add(comp.entryLa || (comp.subjects || [])[0]);
      (comp.subjects || []).forEach((s) => add(s));
      return out;
    }
  }
  if (group?.single) {
    add(group.parentLa);
    add(group.entryLabel);
    (group.subjects || []).forEach((s) => add(s));
    return out;
  }
  add(cell.label);
  return out;
}

async function upsertMark(institutionId, batchId, learnerId, regId, la, marks, dryRun) {
  if (dryRun) return;
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [institutionId, batchId, learnerId, regId, la, marks, null, USER_ID, "entered",
     JSON.stringify({ source: "fix-merit-missing-marks-joel", batch_number: BATCH_NO })]
  );
}

async function upsertAbsentX(institutionId, batchId, learnerId, regId, la, dryRun) {
  if (dryRun) return;
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,NULL,'X',?,?,?)
     ON DUPLICATE KEY UPDATE marks=NULL, special_code='X', entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [institutionId, batchId, learnerId, regId, la, USER_ID, "entered",
     JSON.stringify({ source: "fix-merit-missing-marks-joel-absent", batch_number: BATCH_NO })]
  );
}

async function deleteBlockingXY(institutionId, batchId, learnerId, la, dryRun) {
  if (dryRun) return;
  await query(
    `DELETE FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?
       AND special_code IN ('X','Y')`,
    [institutionId, batchId, learnerId, la]
  ).catch(() => null);
}

async function ensureReg(institutionId, batchId, learner) {
  const existing = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [institutionId, batchId, learner.id]
  ).catch(() => []);
  if (existing[0]?.id) return Number(existing[0].id);
  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [institutionId, batchId, learner.id, learner.full_name, learner.admission_number, learner.grade, learner.stream, "registered", 1]
  ).catch(() => null);
  return Number(res?.insertId || 0);
}

async function invalidateCache(institutionId) {
  try {
    const meritSvc = require("../src/services/institutionMeritReportService");
    if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
      await meritSvc.invalidateInstitutionMeritReportCache(institutionId);
      return;
    }
  } catch (_) { /* fall through */ }
  await cacheService.delPrefix(`imis:merit-report:${institutionId}:`).catch(() => null);
  await cacheService.delPrefix(`merit-report:${institutionId}:`).catch(() => null);
}

function buildMarksView(rawRows, modMap, grade) {
  const entryMap = bestMarkMapFromRows(rawRows);
  const marksObj = {};
  entryMap.forEach((v, la) => { marksObj[la] = v; });
  modMap.forEach((v, la) => {
    if (typeof v === "number" && (marksObj[la] == null || marksObj[la] === "X" || marksObj[la] === "Y")) {
      marksObj[la] = v;
    }
  });
  const reconciled = reconcileJoelCompositeMarksInMap(coalesceMarksMapAliases(marksObj, grade), grade);
  const joelRow = buildJoelMeritRow(reconciled, grade, getColumnGroups(grade));
  return { entryMap, modMap, reconciled, joelRow, pool: numericPool(entryMap, modMap) };
}

function collectGaps(joelRow, pool, grade) {
  const groups = getColumnGroups(grade);
  const gaps = [];
  for (const cell of joelRow.cells) {
    if (!isMissingDisplay(cell.value)) continue;
    const group = groups.find((g) => g.label === cell.groupLabel);
    if (group && !group.single) {
      const totalComp = (group.components || []).find((c) => c.total);
      if (totalComp && cell.label !== totalComp.label) {
        const totalCell = joelRow.cells.find(
          (c) => c.groupLabel === cell.groupLabel && c.label === totalComp.label
        );
        if (totalCell && !isMissingDisplay(totalCell.value)) continue;
      }
    }
    const hit = findNumericForCell(cell, pool, grade);
    gaps.push({
      cell: cell.label,
      group: cell.groupLabel,
      merit_shows: cell.value == null ? "—" : cell.value,
      fixable: Boolean(hit),
      restored: hit?.val ?? null,
      from: hit ? `${hit.src}/${hit.label}` : null
    });
  }
  return gaps;
}

function partLasForGroup(group) {
  const out = [];
  if (!group || group.single) return out;
  (group.components || []).forEach((comp) => {
    if (comp.total) return;
    if (comp.entryLa) out.push(comp.entryLa);
    (comp.subjects || []).forEach((s) => out.push(s));
  });
  return [...new Set(out)];
}

function totalLasForGroup(group) {
  if (!group || group.single) return [];
  const totalComp = (group.components || []).find((c) => c.total);
  if (!totalComp) return [];
  const out = [...(totalComp.subjects || []), totalComp.entryLa, group.parentLa, group.entryLabel].filter(Boolean);
  return [...new Set(out)];
}

function groupHasNumericTotal(group, entryMap, modMap) {
  for (const la of totalLasForGroup(group)) {
    const v = entryMap.get(la) ?? modMap.get(la);
    if (typeof v === "number" && !Number.isNaN(v)) return true;
  }
  return false;
}

function printReport(title, report, remaining) {
  console.log(`\n${"=".repeat(16)} ${title} ${"=".repeat(16)}`);
  Object.keys(report).sort((a, b) => (gradeNum(b) || 0) - (gradeNum(a) || 0)).forEach((gk) => {
    console.log(`\n================ ${gk} ================`);
    Object.keys(report[gk]).sort().forEach((st) => {
      const rows = report[gk][st];
      console.log(`\n  --- Stream: ${st} (${rows.length} learner(s)) ---`);
      rows.forEach((r) => {
        if (r.fixes?.length) {
          r.fixes.forEach((f) => {
            console.log(`    [FIXED] ${r.name}: ${f.group}/${f.cell} '${f.merit_shows}' -> ${f.restored} (${f.from}) [${f.wrote.join(", ")}]`);
          });
        }
        if (r.gaps?.length) {
          const items = r.gaps.map((g) => `${g.group}/${g.cell}='${g.merit_shows}'${g.fixable ? ` (can fix from ${g.from}: ${g.restored})` : " (NO SOURCE)"}`).join("; ");
          console.log(`    [GAP] ${r.name}: ${items}`);
        }
      });
    });
  });
  if (remaining) {
    console.log(`\n--- Remaining unfixed cells: ${remaining.total}`);
    Object.keys(remaining.byGrade || {}).sort((a, b) => (gradeNum(b) || 0) - (gradeNum(a) || 0)).forEach((gk) => {
      console.log(`  ${gk}: ${remaining.byGrade[gk]}`);
    });
  }
}

async function main() {
  const gradeLabel = GRADE_FILTER ? ` grade ${GRADE_FILTER}` : (TARGET_GRADES ? ` grades ${TARGET_GRADES.join(",")}` : " all grades");
  console.log(`[IMIS] Fix merit missing marks — batch ${BATCH_NO}${gradeLabel} (${DRY_RUN ? "DRY-RUN" : "APPLY"})${ALLOW_ABSENT_X ? " [allow-absent-x]" : ""}`);

  const batchRows = await query(
    `SELECT id, batch_number, grade FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, BATCH_NO]
  );
  if (!batchRows.length) { console.error("[IMIS] Batch not found."); process.exit(1); }
  const batchId = Number(batchRows[0].id);

  const learners = await query(
    `SELECT id, full_name, grade, form_name, stream, admission_number FROM learners WHERE institution_id=?`, [JOEL_INST]
  );
  const meta = new Map(learners.map((l) => [Number(l.id), l]));

  const emrAll = await query(
    `SELECT id, learner_id, learning_area, marks, special_code, updated_at FROM exam_marks_records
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
  console.log("[IMIS] Learners with batch marks/moderation:", learnerIds.size);
  console.log("[IMIS] By grade:", JSON.stringify(gradeCounts));

  let yToX = 0;
  if (!DRY_RUN) {
    const yRes = await query(
      `UPDATE exam_marks_records SET special_code='X', updated_at=NOW()
       WHERE institution_id=? AND batch_id=? AND UPPER(COALESCE(special_code,''))='Y'`,
      [JOEL_INST, batchId]
    ).catch(() => null);
    yToX = Number(yRes?.affectedRows || 0);
    if (yToX) console.log(`[IMIS] Y→X converted in exam_marks_records: ${yToX}`);
  }

  const report = {};
  const beforeGaps = {};
  let syncFromMod = 0;
  let xyDeleted = 0;
  let totalFixes = 0;
  let absentXWrites = 0;
  let learnersFixed = 0;
  let cellsFixed = 0;

  for (const lid of learnerIds) {
    const m = meta.get(lid);
    if (!m) continue;
    const grade = m.grade || m.form_name || "Grade 7";
    const gN = gradeNum(grade);
    if (!gradeAllowed(gN)) continue;

    const rawRows = emrByLearner.get(lid) || [];
    const modMap = modByLearner.get(lid) || new Map();
    let view = buildMarksView(rawRows, modMap, grade);

    const preGaps = collectGaps(view.joelRow, view.pool, grade);
    if (preGaps.length) {
      const gk = `Grade ${gN}`;
      const stream = m.stream || "(no stream)";
      beforeGaps[gk] = beforeGaps[gk] || {};
      beforeGaps[gk][stream] = beforeGaps[gk][stream] || [];
      beforeGaps[gk][stream].push({ learner_id: lid, name: m.full_name, gaps: preGaps });
    }

    const regId = DRY_RUN ? 0 : await ensureReg(JOEL_INST, batchId, { ...m, id: lid, grade });
    const learnerFixes = [];
    let learnerChanged = false;

    // Phase 1: sync all numeric marks from moderation → entry
    for (const [la, val] of modMap.entries()) {
      if (typeof val !== "number") continue;
      const cur = view.entryMap.get(la);
      if (cur === val) continue;
      if (typeof cur === "number") continue;
      await deleteBlockingXY(JOEL_INST, batchId, lid, la, DRY_RUN);
      await upsertMark(JOEL_INST, batchId, lid, regId, la, val, DRY_RUN);
      syncFromMod += 1;
      learnerChanged = true;
      learnerFixes.push({ phase: "sync-mod", cell: la, merit_shows: cur == null ? "—" : cur, restored: val, from: "moderation", wrote: [`${la}=${val}`] });
    }

    // Phase 2: delete X/Y when numeric exists anywhere in same group/base
    for (const r of rawRows) {
      const code = String(r.special_code || "").toUpperCase();
      if (code !== "X" && code !== "Y") continue;
      const la = r.learning_area;
      const b = baseSubject(la);
      const hasNumeric = [...view.entryMap.entries(), ...modMap.entries()].some(([k, v]) =>
        typeof v === "number" && (norm(k) === norm(la) || baseSubject(k) === b)
      );
      if (hasNumeric) {
        await deleteBlockingXY(JOEL_INST, batchId, lid, la, DRY_RUN);
        xyDeleted += 1;
        learnerChanged = true;
      }
    }

    // Phase 2b: delete X on component parts when group total is numeric (total-only CSV rows)
    for (const group of getColumnGroups(grade)) {
      if (group.single || !groupHasNumericTotal(group, view.entryMap, modMap)) continue;
      for (const la of partLasForGroup(group)) {
        const cur = view.entryMap.get(la);
        if (cur !== "X" && cur !== "Y") continue;
        await deleteBlockingXY(JOEL_INST, batchId, lid, la, DRY_RUN);
        xyDeleted += 1;
        learnerChanged = true;
      }
    }

    // Refresh view after phase 1/2 for this learner
    if (learnerChanged && !DRY_RUN) {
      const refreshed = await query(
        `SELECT id, learner_id, learning_area, marks, special_code FROM exam_marks_records
         WHERE institution_id=? AND batch_id=? AND learner_id=?`,
        [JOEL_INST, batchId, lid]
      ).catch(() => rawRows);
      view = buildMarksView(refreshed, modMap, grade);
    }

    // Phase 3: fill component/total gaps
    for (const cell of view.joelRow.cells) {
      if (!isMissingDisplay(cell.value)) continue;
      const hit = findNumericForCell(cell, view.pool, grade);
      if (!hit) continue;
      const writes = writesForCell(cell, hit, grade);
      if (!writes.length) continue;
      for (const w of writes) {
        await deleteBlockingXY(JOEL_INST, batchId, lid, w.la, DRY_RUN);
        await upsertMark(JOEL_INST, batchId, lid, regId, w.la, w.marks, DRY_RUN);
        totalFixes += 1;
      }
      learnerFixes.push({
        phase: "split",
        cell: cell.label,
        group: cell.groupLabel,
        merit_shows: cell.value == null ? "—" : cell.value,
        restored: hit.val,
        from: `${hit.src}/${hit.label}`,
        wrote: writes.map((w) => `${w.la}=${w.marks}`)
      });
      cellsFixed += 1;
    }

    // Phase 4 (optional): remaining missing cells → X — disabled by default (harmful for total-only grades)
    if (ALLOW_ABSENT_X) {
      for (const cell of view.joelRow.cells) {
        if (!isMissingDisplay(cell.value)) continue;
        const hit = findNumericForCell(cell, view.pool, grade);
        if (hit) continue;
        const groups = getColumnGroups(grade);
        const group = groups.find((g) => g.label === cell.groupLabel);
        if (group && !group.single) {
          const totalComp = (group.components || []).find((c) => c.total);
          if (totalComp && cell.label !== totalComp.label && groupHasNumericTotal(group, view.entryMap, modMap)) {
            continue;
          }
        }
        const targets = absentLaTargetsForCell(cell, grade);
        for (const la of targets) {
          const cur = view.entryMap.get(la);
          if (typeof cur === "number") continue;
          if (cur === "X") continue;
          await upsertAbsentX(JOEL_INST, batchId, lid, regId, la, DRY_RUN);
          absentXWrites += 1;
          learnerFixes.push({
            phase: "absent-x",
            cell: cell.label,
            group: cell.groupLabel,
            merit_shows: cell.value == null ? "—" : cell.value,
            restored: "X",
            from: "no-source",
            wrote: [`${la}=X`]
          });
        }
      }
    }

    if (learnerFixes.length) {
      learnersFixed += 1;
      const gk = `Grade ${gN}`;
      const stream = m.stream || "(no stream)";
      report[gk] = report[gk] || {};
      report[gk][stream] = report[gk][stream] || [];
      report[gk][stream].push({ learner_id: lid, name: m.full_name, fixes: learnerFixes });
    }
  }

  printReport("BEFORE — gaps per grade / stream / learner", beforeGaps, null);
  printReport("FIXES APPLIED", report, null);

  let remaining = { total: 0, byGrade: {}, report: {} };
  if (!DRY_RUN) {
    console.log("\n[IMIS] Full moderation rebuild…");
    await wf.processModeration(query, JOEL_INST, batchId, {}, USER_ID);
    console.log("[IMIS] Regenerating merit list…");
    await wf.generateMeritList(query, JOEL_INST, batchId, USER_ID);
    await invalidateCache(JOEL_INST);

    const modAfter = await query(
      `SELECT marks_json FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
      [JOEL_INST, batchId]
    ).catch(() => []);
    const modAfterByLearner = new Map();
    if (modAfter[0]?.marks_json) {
      let json = modAfter[0].marks_json;
      if (typeof json === "string") { try { json = JSON.parse(json); } catch { json = null; } }
      (json?.learners || []).forEach((l) => {
        const m = new Map();
        Object.entries(l.subjects || {}).forEach(([la, sub]) => {
          const v = markFromModSub(sub);
          if (v != null) m.set(la, v);
        });
        modAfterByLearner.set(Number(l.learner_id), m);
      });
    }

    for (const lid of learnerIds) {
      const m = meta.get(lid);
      if (!m) continue;
      const grade = m.grade || m.form_name || "Grade 7";
      const gN = gradeNum(grade);
      if (!gradeAllowed(gN)) continue;
      const refreshed = await query(
        `SELECT learner_id, learning_area, marks, special_code FROM exam_marks_records
         WHERE institution_id=? AND batch_id=? AND learner_id=?`,
        [JOEL_INST, batchId, lid]
      ).catch(() => []);
      const modMap = modAfterByLearner.get(lid) || new Map();
      const view = buildMarksView(refreshed, modMap, grade);
      const stillMissing = collectGaps(view.joelRow, view.pool, grade);
      if (!stillMissing.length) continue;
      remaining.total += stillMissing.length;
      const gk = `Grade ${gN}`;
      remaining.byGrade[gk] = (remaining.byGrade[gk] || 0) + stillMissing.length;
      const stream = m.stream || "(no stream)";
      remaining.report[gk] = remaining.report[gk] || {};
      remaining.report[gk][stream] = remaining.report[gk][stream] || [];
      const unfixable = stillMissing.filter((g) => !g.fixable);
      remaining.report[gk][stream].push({ learner_id: lid, name: m.full_name, gaps: stillMissing, unfixable: unfixable.length });
    }
    printReport("AFTER — remaining gaps", remaining.report, remaining);
  }

  console.log(`\n================ SUMMARY ================`);
  console.log(`Learners fixed: ${learnersFixed}`);
  console.log(`Moderation→entry sync rows: ${syncFromMod}`);
  console.log(`X/Y rows removed: ${xyDeleted}`);
  console.log(`Y→X bulk converted: ${yToX}`);
  console.log(`Component cells fixed: ${cellsFixed}`);
  console.log(`Absent X writes: ${absentXWrites}`);
  console.log(`Mark rows ${DRY_RUN ? "planned" : "written"}: ${totalFixes + syncFromMod + absentXWrites}`);
  if (!DRY_RUN) console.log(`Remaining gap cells after rebuild: ${remaining.total}`);

  const outPath = path.join(__dirname, "data", "merit-missing-marks-fix-report.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({
    batch: BATCH_NO, batch_id: batchId, dry_run: DRY_RUN,
    learnersFixed, syncFromMod, xyDeleted, yToX, cellsFixed, absentXWrites, totalFixes,
    gradeCounts, beforeGaps, report, remaining
  }, null, 2));
  console.log(`[IMIS] Report: ${outPath}`);
  if (DRY_RUN) console.log("[IMIS] DRY-RUN — re-run without --dry-run to apply.");
  else console.log("[IMIS] DONE. Hard-refresh (Ctrl+Shift+R).");
  process.exit(remaining.total > 0 && !DRY_RUN ? 2 : 0);
}

main().catch((err) => { console.error("[IMIS] Fix failed:", err.message || err); process.exit(1); });
