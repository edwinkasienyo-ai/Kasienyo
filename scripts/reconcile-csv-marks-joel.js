#!/usr/bin/env node
"use strict";

/**
 * Reconcile Joel Omino whole-school CSV → exam_marks_records → moderation → merit.
 *
 * Rules:
 *   - Grades 9→1 except Grade 6 (no marks in CSV — skipped).
 *   - Grade 5/4: SST column only — never write SSTRE; delete existing SSTRE rows.
 *   - Grade 1–3: if only TOT/Jumla entered (parts empty in CSV), store total only (no split);
 *     delete phantom GRM/READ/LUG/KUS; all marks capped at 100.
 *   - X in CSV → special_code X; empty → no write (except phantom cleanup).
 *
 * Usage:
 *   node scripts/reconcile-csv-marks-joel.js --batch 26-27-02-MT-ALL-001
 *   node scripts/reconcile-csv-marks-joel.js --batch 26-27-02-MT-ALL-001 --dry-run
 *   node scripts/reconcile-csv-marks-joel.js --csv scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv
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
  getColumnGroups,
  splitEvenNumericTotal
} = require("../src/services/joelOminoLearningAreaGroups");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}

const BATCH_NO = arg("--batch") || "26-27-02-MT-ALL-001";
const DRY_RUN = process.argv.includes("--dry-run");
const PARSE_ONLY = process.argv.includes("--parse-only");
const DEFAULT_CSV = path.join(__dirname, "data", "whole-school-marks-26-27-02-MT-ALL-001.csv");
const CSV_PATH = arg("--csv") || DEFAULT_CSV;

function gradeNum(g) {
  const m = String(g || "").match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

function norm(s) {
  return String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQ = !inQ;
      }
      continue;
    }
    if (ch === "," && !inQ) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

function parseCell(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return { type: "empty" };
  if (/^x$/i.test(s)) return { type: "x" };
  if (/^y$/i.test(s)) return { type: "x" };
  const n = Number(s);
  if (!Number.isNaN(n)) return { type: "number", value: n };
  return { type: "empty" };
}

/** Positional column map per grade band (CSV indices after NO, Grade, Stream, Name, Adm). */
function columnSchema(gN) {
  if (gN >= 7 && gN <= 9) {
    return [
      { idx: 5, entryLa: "English Grammar", aliases: ["English Grammar", "GRM"] },
      { idx: 6, entryLa: "English Composition", aliases: ["English Composition", "COMP"] },
      { idx: 7, entryLa: "English Literature", aliases: ["English Literature", "English"], total: true, parts: ["English Grammar", "English Composition"] },
      { idx: 8, entryLa: "Kiswahili Lugha", aliases: ["Kiswahili Lugha", "LUG"] },
      { idx: 9, entryLa: "Kiswahili Insha", aliases: ["Kiswahili Insha", "INS"] },
      { idx: 10, entryLa: "Kiswahili Jumla", aliases: ["Kiswahili Jumla", "Kiswahili"], total: true, parts: ["Kiswahili Lugha", "Kiswahili Insha"] },
      { idx: 11, entryLa: "Mathematics", aliases: ["Mathematics"] },
      { idx: 12, entryLa: "Integrated Science Paper 1", aliases: ["Integrated Science Paper 1", "Integrated Science Theory"] },
      { idx: 13, entryLa: "Integrated Science Paper 2", aliases: ["Integrated Science Paper 2", "Integrated Science Practical"] },
      { idx: 14, entryLa: "Integrated Science", aliases: ["Integrated Science"], total: true, parts: ["Integrated Science Paper 1", "Integrated Science Paper 2"] },
      { idx: 15, entryLa: "Social Studies", aliases: ["Social Studies", "SST"] },
      { idx: 16, entryLa: "Religious Education", aliases: ["Religious Education", "CRE", "RE"] },
      { idx: 17, entryLa: "Agriculture and Nutrition", aliases: ["Agriculture and Nutrition", "Agriculture", "AGR"] },
      { idx: 18, entryLa: "Pre-Technical Studies", aliases: ["Pre-Technical Studies", "PT"] },
      { idx: 19, entryLa: "Creative Arts and Sports", aliases: ["Creative Arts and Sports", "Creative Arts", "CRT", "Sports & PE"] }
    ];
  }
  if (gN === 4 || gN === 5) {
    return [
      { idx: 5, entryLa: "English/KSL", aliases: ["English/KSL", "English Number", "English"] },
      { idx: 6, entryLa: "Kiswahili/KSL", aliases: ["Kiswahili/KSL", "Kiswahili/Kenya Sign Language", "Kiswahili"] },
      { idx: 7, entryLa: "Mathematics", aliases: ["Mathematics"] },
      { idx: 8, entryLa: "Science and Technology", aliases: ["Science and Technology", "Science & Technology", "Integrated Science"] },
      { idx: 9, entryLa: "Agriculture and Nutrition", aliases: ["Agriculture and Nutrition", "Agriculture", "AGR"] },
      { idx: 10, entryLa: "Social Studies", aliases: ["Social Studies", "SST", "SSTRE"] },
      { idx: 12, entryLa: "Religious Education", aliases: ["Religious Education", "CRE", "RE"] },
      { idx: 13, entryLa: "Creative Arts", aliases: ["Creative Arts", "Creative Arts and Sports"] }
    ];
  }
  if (gN >= 1 && gN <= 3) {
    return [
      { idx: 5, entryLa: "English Grammar", aliases: ["English Grammar", "GRM"] },
      { idx: 6, entryLa: "English Reading", aliases: ["English Reading", "READ"] },
      { idx: 7, entryLa: "English Literature", aliases: ["English Literature", "English"], total: true, parts: ["English Grammar", "English Reading"] },
      { idx: 8, entryLa: "Kiswahili Lugha", aliases: ["Kiswahili Lugha", "LUG"] },
      { idx: 9, entryLa: "Kiswahili Kusoma", aliases: ["Kiswahili Kusoma", "KUS"] },
      { idx: 10, entryLa: "Kiswahili Jumla", aliases: ["Kiswahili Jumla", "Kiswahili", "JUM"], total: true, parts: ["Kiswahili Lugha", "Kiswahili Kusoma"] },
      { idx: 11, entryLa: "Indigenous Language Activities", aliases: ["Indigenous Language Activities"] },
      { idx: 12, entryLa: "Mathematical Activities", aliases: ["Mathematical Activities", "Mathematics"] },
      { idx: 13, entryLa: "Integrated Learning Activities", aliases: ["Integrated Learning Activities", "ILA"] }
    ];
  }
  return [];
}

function isLearnerRow(cells) {
  const g = cells[1] || "";
  return /^grade\s*\d/i.test(g) && cells[3] && cells[4];
}

function isGradeHeaderRow(cells) {
  return /^grade\s*\d/i.test(cells[0] || "") && !cells[3];
}

function readCsvRows(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const learners = [];
  let currentGrade = null;

  for (const line of lines) {
    const cells = parseCsvLine(line);
    if (isGradeHeaderRow(cells)) {
      currentGrade = cells[0].trim();
      continue;
    }
    if (!isLearnerRow(cells)) continue;
    const gN = gradeNum(cells[1] || currentGrade);
    if (!gN || gN === 6) continue;
    learners.push({
      grade: cells[1] || currentGrade,
      gradeNum: gN,
      stream: cells[2] || "",
      name: cells[3] || "",
      admission: cells[4] || "",
      cells
    });
  }
  return learners;
}

/** Grade 4/5 CSV has separate SST (idx 10) and SSTRE (idx 11); SSTRE is the same LA as Social Studies. */
function socialStudiesFromCsvRow(row) {
  const gN = row.gradeNum;
  if (gN !== 4 && gN !== 5) return null;
  const sst = parseCell(row.cells[10]);
  if (sst.type === "number" || sst.type === "x") return sst;
  const sstre = parseCell(row.cells[11]);
  if (sstre.type === "number" || sstre.type === "x") return sstre;
  return null;
}

const G123_LITERACY_LAS = [
  "English Grammar", "English Reading", "English Literature", "English", "TOT",
  "Literacy Activities (English/Braille)", "Literacy Activities", "English Language Activities"
];
const G123_KISWAHILI_LAS = [
  "Kiswahili Lugha", "Kiswahili Kusoma", "Kiswahili Jumla", "Kiswahili", "JUM", "Jumla",
  "Kiswahili Language Activities/KSL", "Kiswahili Language Activities",
  "Kiswahili Language Activities/Kenya Sign Language Activities"
];

function csvCompositeEmpty(row, partIdxs, totalIdx) {
  const cells = [partIdxs, totalIdx].flat().map((idx) => parseCell(row.cells[idx]));
  return cells.every((c) => c.type === "empty");
}

function buildExpectedMarks(row) {
  const schema = columnSchema(row.gradeNum);
  const expected = new Map();
  const deletes = [];

  for (const col of schema) {
    const cell = parseCell(row.cells[col.idx]);
    if (cell.type === "empty") continue;

    if (col.total && col.parts?.length) {
      const partVals = col.parts.map((p) => {
        const partCol = schema.find((c) => c.entryLa === p);
        return partCol ? parseCell(row.cells[partCol.idx]) : { type: "empty" };
      });
      const partsHaveData = partVals.some((v) => v.type === "number" || v.type === "x");
      if (!partsHaveData && cell.type === "number") {
        expected.set(col.entryLa, cell.value);
        (col.parts || []).forEach((p) => deletes.push(p));
        continue;
      }
      if (!partsHaveData && cell.type === "x") {
        expected.set(col.entryLa, "X");
        (col.parts || []).forEach((p) => deletes.push(p));
        continue;
      }
    }

    if (cell.type === "number") {
      expected.set(col.entryLa, cell.value);
    } else if (cell.type === "x") {
      expected.set(col.entryLa, "X");
    }
  }

  if (row.gradeNum >= 1 && row.gradeNum <= 3) {
    if (csvCompositeEmpty(row, [5, 6], 7)) {
      G123_LITERACY_LAS.forEach((la) => deletes.push(la));
    } else {
      const grm = parseCell(row.cells[5]);
      const read = parseCell(row.cells[6]);
      const tot = parseCell(row.cells[7]);
      if (grm.type === "empty" && read.type === "empty" && tot.type === "number") {
        ["English Grammar", "English Reading"].forEach((la) => deletes.push(la));
      }
    }
    if (csvCompositeEmpty(row, [8, 9], 10)) {
      G123_KISWAHILI_LAS.forEach((la) => deletes.push(la));
    } else {
      const lug = parseCell(row.cells[8]);
      const kus = parseCell(row.cells[9]);
      const jumla = parseCell(row.cells[10]);
      if (lug.type === "empty" && kus.type === "empty" && jumla.type === "number") {
        ["Kiswahili Lugha", "Kiswahili Kusoma"].forEach((la) => deletes.push(la));
      }
    }
  }

  if (row.gradeNum === 4 || row.gradeNum === 5) {
    const ss = socialStudiesFromCsvRow(row);
    if (ss?.type === "number") expected.set("Social Studies", ss.value);
    else if (ss?.type === "x") expected.set("Social Studies", "X");
  }

  return { expected, deletes: [...new Set(deletes)] };
}

function nameTokens(s) {
  return norm(s).split(/\s+/).filter(Boolean);
}

function tokenOverlapScore(a, b) {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (!ta.length || !tb.length) return 0;
  const setB = new Set(tb);
  let hit = 0;
  ta.forEach((t) => { if (setB.has(t)) hit += 1; });
  return hit / Math.max(ta.length, tb.length);
}

async function loadLearnerIndex(institutionId) {
  const rows = await query(
    `SELECT id, full_name, form_name, admission_number, grade, stream
     FROM learners WHERE institution_id=?`,
    [institutionId]
  ).catch(() => []);

  const byAdm = new Map();
  const byNameStream = new Map();
  const byGradeStream = new Map();

  for (const r of rows) {
    const rec = {
      id: Number(r.id),
      full_name: r.full_name || r.form_name,
      admission_number: String(r.admission_number || "").trim(),
      grade: r.grade || r.form_name,
      stream: r.stream || ""
    };
    const adm = rec.admission_number.toUpperCase();
    if (adm) {
      byAdm.set(adm, rec);
      byAdm.set(adm.replace(/^LIN-/i, ""), rec);
      const digits = adm.replace(/\D/g, "");
      if (digits) byAdm.set(digits, rec);
    }
    const nk = `${norm(rec.full_name)}|${norm(rec.stream)}`;
    byNameStream.set(nk, rec);
    const gsk = `${norm(rec.grade)}|${norm(rec.stream)}`;
    if (!byGradeStream.has(gsk)) byGradeStream.set(gsk, []);
    byGradeStream.get(gsk).push(rec);
  }
  return { byAdm, byNameStream, byGradeStream };
}

function resolveLearner(row, index) {
  const adm = String(row.admission || "").trim().toUpperCase();
  if (adm && index.byAdm.has(adm)) return index.byAdm.get(adm);
  if (adm) {
    const key = adm.replace(/^LIN-/i, "");
    if (index.byAdm.has(key)) return index.byAdm.get(key);
    const digits = adm.replace(/\D/g, "");
    if (digits && index.byAdm.has(digits)) return index.byAdm.get(digits);
  }
  const nk = `${norm(row.name)}|${norm(row.stream)}`;
  if (index.byNameStream.has(nk)) return index.byNameStream.get(nk);

  const gsk = `${norm(row.grade)}|${norm(row.stream)}`;
  const pool = index.byGradeStream?.get(gsk) || [];
  let best = null;
  let bestScore = 0;
  for (const c of pool) {
    const score = tokenOverlapScore(row.name, c.full_name);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  if (best && bestScore >= 0.75) return best;
  return null;
}

const MAX_MARK = 100;

function capMark(val) {
  if (val == null || val === "X" || val === "Y") return val;
  const n = Number(val);
  if (Number.isNaN(n)) return val;
  return Math.min(MAX_MARK, Math.max(0, Math.round(n * 10) / 10));
}

async function upsertMark(institutionId, batchId, learnerId, regId, la, marks, dryRun) {
  if (dryRun) return;
  const stored = marks == null ? null : capMark(marks);
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code), entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [
      institutionId, batchId, learnerId, regId, la,
      stored == null ? null : stored,
      stored == null ? "X" : null,
      USER_ID, "entered",
      JSON.stringify({ source: "reconcile-csv-marks-joel", batch_number: BATCH_NO })
    ]
  );
}

async function deleteMark(institutionId, batchId, learnerId, la, dryRun) {
  if (dryRun) return;
  await query(
    `DELETE FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?`,
    [institutionId, batchId, learnerId, la]
  ).catch(() => null);
}

async function deleteSstre(institutionId, batchId, dryRun) {
  if (dryRun) return 0;
  const r = await query(
    `DELETE m FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade IN ('Grade 4','Grade 5')
       AND LOWER(TRIM(m.learning_area)) = 'sstre'`,
    [institutionId, batchId]
  ).catch(() => ({ affectedRows: 0 }));
  return Number(r?.affectedRows || 0);
}

async function ensureReg(institutionId, batchId, learner) {
  const existing = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [institutionId, batchId, learner.id]
  ).catch(() => []);
  if (existing[0]?.id) return Number(existing[0].id);
  const bySession = await query(
    `SELECT id FROM exam_candidate_registrations
     WHERE institution_id=? AND learner_id=? AND session_id=1 LIMIT 1`,
    [institutionId, learner.id]
  ).catch(() => []);
  if (bySession[0]?.id) return Number(bySession[0].id);
  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      institutionId, batchId, learner.id, learner.full_name, learner.admission_number,
      learner.grade, learner.stream, "registered", 1
    ]
  ).catch(() => null);
  return Number(res?.insertId || 0);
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

function meritGaps(csvExpected, joelRow) {
  const gaps = [];
  const grade = joelRow.grade || "Grade 1";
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
        const hasTotalInCsv = totalAliases.some((la) => csvExpected.has(la));
        if (hasTotalInCsv) continue;
      }
    }
    let hit = null;
    if (group?.single) {
      for (const [la, val] of csvExpected.entries()) {
        if ((group.subjects || []).includes(la) || la === group.parentLa) {
          if (typeof val === "number" || val === "X") { hit = val; break; }
        }
      }
    } else {
      const comp = (group?.components || []).find((c) => c.label === cell.label);
      if (comp) {
        const aliases = [...(comp.subjects || []), comp.entryLa].filter(Boolean);
        for (const la of aliases) {
          if (csvExpected.has(la)) { hit = csvExpected.get(la); break; }
        }
      }
    }
    if (hit != null) gaps.push({ cell: cell.label, group: cell.groupLabel, csv: hit, merit: cell.value });
  }
  return gaps;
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

async function main() {
  if (!fs.existsSync(CSV_PATH)) {
    console.error(`[IMIS] CSV not found: ${CSV_PATH}`);
    process.exit(1);
  }

  const csvRows = readCsvRows(CSV_PATH);
  const byGrade = {};
  let totalOnlyG1 = 0;
  for (const row of csvRows) {
    byGrade[row.grade] = (byGrade[row.grade] || 0) + 1;
    if (row.gradeNum === 1) {
      const g = parseCell(row.cells[5]);
      const r = parseCell(row.cells[6]);
      const t = parseCell(row.cells[7]);
      if (t.type === "number" && g.type === "empty" && r.type === "empty") totalOnlyG1 += 1;
    }
  }

  if (PARSE_ONLY) {
    console.log(JSON.stringify({
      csv_path: CSV_PATH,
      learners: csvRows.length,
      by_grade: byGrade,
      grade1_english_total_only: totalOnlyG1
    }, null, 2));
    process.exit(0);
  }

  console.log(`[IMIS] CSV reconcile — ${BATCH_NO} ${DRY_RUN ? "(DRY RUN)" : ""}`);
  console.log(`[IMIS] Source: ${CSV_PATH}`);

  const batchRows = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, BATCH_NO]
  );
  if (!batchRows.length) {
    console.error("[IMIS] Batch not found.");
    process.exit(1);
  }
  const batchId = Number(batchRows[0].id);

  console.log(`[IMIS] CSV learner rows (excl. Grade 6): ${csvRows.length}`);

  const learnerIndex = await loadLearnerIndex(JOEL_INST);
  const audit = {
    batch: BATCH_NO,
    batch_id: batchId,
    dry_run: DRY_RUN,
    csv_learners: csvRows.length,
    not_found: [],
    fixes: {},
    remaining_gaps: {},
    summary: {}
  };

  let writes = 0;
  let deletes = 0;
  let phantomDeletes = 0;
  let learnersTouched = 0;

  for (const row of csvRows) {
    const learner = resolveLearner(row, learnerIndex);
    if (!learner) {
      audit.not_found.push({ grade: row.grade, stream: row.stream, name: row.name, admission: row.admission });
      continue;
    }

    const { expected, deletes: phantomParts } = buildExpectedMarks(row);
    if (!expected.size && !phantomParts.length) continue;

    const regId = DRY_RUN ? 0 : await ensureReg(JOEL_INST, batchId, learner);

    const beforeRows = await query(
      `SELECT learning_area, marks, special_code FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [JOEL_INST, batchId, learner.id]
    ).catch(() => []);
    const beforeMap = dbMarkMap(beforeRows);

    const learnerFixes = [];

    for (const [la, val] of expected.entries()) {
      const cur = beforeMap.get(la);
      const same = (val === "X" && cur === "X") || (typeof val === "number" && typeof cur === "number" && Math.abs(cur - val) < 0.05);
      if (same) continue;
      await upsertMark(JOEL_INST, batchId, learner.id, regId, la, val === "X" ? null : val, DRY_RUN);
      learnerFixes.push({ action: "upsert", la, from: cur == null ? "—" : cur, to: val });
      writes += 1;
    }

    for (const la of phantomParts) {
      if (!beforeMap.has(la)) continue;
      await deleteMark(JOEL_INST, batchId, learner.id, la, DRY_RUN);
      learnerFixes.push({ action: "delete-phantom", la, from: beforeMap.get(la), to: null });
      phantomDeletes += 1;
      deletes += 1;
    }

    if (learnerFixes.length) {
      learnersTouched += 1;
      const gk = row.grade;
      const sk = row.stream || "(no stream)";
      audit.fixes[gk] = audit.fixes[gk] || {};
      audit.fixes[gk][sk] = audit.fixes[gk][sk] || [];
      audit.fixes[gk][sk].push({
        learner_id: learner.id,
        name: learner.full_name,
        admission: learner.admission_number,
        fixes: learnerFixes
      });
    }
  }

  const sstreRemoved = await deleteSstre(JOEL_INST, batchId, DRY_RUN);
  if (sstreRemoved) console.log(`[IMIS] Grade 4/5 SSTRE rows removed: ${sstreRemoved}`);

  if (!DRY_RUN) {
    console.log("[IMIS] Rebuilding moderation + merit…");
    await wf.processModeration(query, JOEL_INST, batchId, {}, USER_ID);
    await wf.generateMeritList(query, JOEL_INST, batchId, USER_ID);
    await invalidateCache(JOEL_INST);
  }

  // Post-verify: CSV vs entry vs merit
  let gapCount = 0;
  for (const row of csvRows) {
    const learner = resolveLearner(row, learnerIndex);
    if (!learner) continue;
    const { expected } = buildExpectedMarks(row);
    if (!expected.size) continue;

    const emrRows = await query(
      `SELECT learning_area, marks, special_code FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [JOEL_INST, batchId, learner.id]
    ).catch(() => []);
    const entryMap = dbMarkMap(emrRows);

    const marksObj = {};
    entryMap.forEach((v, la) => { marksObj[la] = v; });
    const reconciled = reconcileJoelCompositeMarksInMap(coalesceMarksMapAliases(marksObj, row.grade), row.grade);
    const joelRow = buildJoelMeritRow(reconciled, row.grade, { learner_name: learner.full_name });

    const entryMismatches = [];
    for (const [la] of expected.entries()) {
      const m = compareExpected(entryMap, expected, la);
      if (m) entryMismatches.push(m);
    }

    const gaps = meritGaps(expected, { ...joelRow, grade: row.grade });
    if (entryMismatches.length || gaps.length) {
      gapCount += 1;
      const gk = row.grade;
      const sk = row.stream || "(no stream)";
      audit.remaining_gaps[gk] = audit.remaining_gaps[gk] || {};
      audit.remaining_gaps[gk][sk] = audit.remaining_gaps[gk][sk] || [];
      audit.remaining_gaps[gk][sk].push({
        learner_id: learner.id,
        name: learner.full_name,
        entry_mismatches: entryMismatches,
        merit_gaps: gaps
      });
    }
  }

  audit.summary = {
    learners_touched: learnersTouched,
    mark_writes: writes,
    mark_deletes: deletes,
    phantom_part_deletes: phantomDeletes,
    sstre_removed: sstreRemoved,
    csv_not_found: audit.not_found.length,
    remaining_gap_learners: gapCount
  };

  const outPath = path.join(__dirname, "data", `reconcile-audit-${String(BATCH_NO).replace(/[^\w.-]+/g, "_")}.json`);
  if (!DRY_RUN) fs.writeFileSync(outPath, JSON.stringify(audit, null, 2));

  console.log("\n=== RECONCILE SUMMARY ===");
  console.log(JSON.stringify(audit.summary, null, 2));
  if (audit.not_found.length) {
    console.log(`\n[IMIS] CSV learners not matched in DB: ${audit.not_found.length}`);
    audit.not_found.slice(0, 10).forEach((r) => console.log(`  - ${r.grade} ${r.stream} ${r.name} (${r.admission})`));
  }
  if (gapCount) {
    console.log(`\n[IMIS] WARNING: ${gapCount} learner(s) still have entry/merit gaps vs CSV.`);
  } else {
    console.log("\n[IMIS] All CSV marks visible in entry + merit pipeline.");
  }
  if (!DRY_RUN) console.log(`\n[IMIS] Full audit written: ${outPath}`);

  process.exit(gapCount ? 1 : 0);
}

module.exports = {
  readCsvRows,
  buildExpectedMarks,
  resolveLearner,
  loadLearnerIndex,
  gradeNum,
  parseCell,
  socialStudiesFromCsvRow,
  meritGaps,
  compareExpected,
  isMissingDisplay
};

if (require.main === module) {
  main().catch((err) => {
    console.error("[IMIS] Reconcile failed:", err.message || err);
    process.exit(1);
  });
}
