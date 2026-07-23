#!/usr/bin/env node
"use strict";

/**
 * Joel Omino — audit & fix Grade 1–3 composite marks (GRM/READ/TOT, LUG/KUS/Jumla, ILA).
 * Detects phantom parent totals, column-shift errors, and mismatches vs CSV source.
 *
 * Usage:
 *   node scripts/audit-g123-composite-marks-joel.js audit --batch 26-27-02-MT-ALL-001
 *   node scripts/audit-g123-composite-marks-joel.js fix --batch 26-27-02-MT-ALL-001
 *   node scripts/audit-g123-composite-marks-joel.js fix --batch 26-27-02-MT-ALL-001 --dry-run
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const {
  buildJoelMeritRow,
  getColumnGroups,
  reconcileJoelCompositeMarksInMap,
  splitEvenNumericTotal
} = require("../src/services/joelOminoLearningAreaGroups");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}

const MODE = String(process.argv[2] || "audit").toLowerCase();
const BATCH_NO = arg("--batch") || "26-27-02-MT-ALL-001";
const DRY_RUN = process.argv.includes("--dry-run");
const DEFAULT_CSV = path.join(__dirname, "data", "whole-school-marks-26-27-02-MT-ALL-001.csv");
const CSV_PATH = arg("--csv") || DEFAULT_CSV;
const OUT_PATH = arg("--out") || path.join(__dirname, "..", "logs", `g123-composite-audit-${Date.now()}.json`);

const PARENT_LAS = {
  literacy: ["English Literature", "English", "Literacy Activities (English/Braille)", "Literacy Activities", "English Language Activities"],
  kiswahili: ["Kiswahili Jumla", "Kiswahili", "JUM", "Jumla", "Kiswahili Language Activities/KSL", "Kiswahili Language Activities"]
};

const MAX_MARK = 100;

function capMark(val) {
  if (val == null || val === "X" || val === "Y") return val;
  const n = Number(val);
  if (Number.isNaN(n)) return n;
  return Math.min(MAX_MARK, Math.max(0, Math.round(n * 10) / 10));
}

function gradeNum(g) {
  const m = String(g || "").match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i += 1; }
      else inQ = !inQ;
      continue;
    }
    if (ch === "," && !inQ) { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

function parseCell(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return { type: "empty" };
  if (/^[xy]$/i.test(s)) return { type: "x" };
  const n = Number(s);
  if (!Number.isNaN(n)) return { type: "number", value: n };
  return { type: "empty" };
}

function readCsvRows(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const learners = [];
  let currentGrade = null;
  for (const line of lines) {
    const cells = parseCsvLine(line);
    if (/^grade\s*\d/i.test(cells[0] || "") && !cells[3]) {
      currentGrade = cells[0].trim();
      continue;
    }
    if (!/^grade\s*\d/i.test(cells[1] || "") || !cells[3]) continue;
    const gN = gradeNum(cells[1] || currentGrade);
    if (!gN || gN > 3) continue;
    learners.push({
      grade: cells[1] || currentGrade,
      gradeNum: gN,
      stream: cells[2] || "",
      name: cells[3] || "",
      admission: cells[4] || "",
      grm: parseCell(cells[5]),
      read: parseCell(cells[6]),
      tot: parseCell(cells[7]),
      lug: parseCell(cells[8]),
      kus: parseCell(cells[9]),
      jumla: parseCell(cells[10]),
      ind: parseCell(cells[11]),
      maths: parseCell(cells[12]),
      ila: parseCell(cells[13])
    });
  }
  return learners;
}

function norm(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function dbMarkMap(rows) {
  const m = new Map();
  (rows || []).forEach((r) => {
    const code = String(r.special_code || "").trim().toUpperCase();
    if (code === "X" || code === "Y") m.set(r.learning_area, code);
    else if (r.marks != null && r.marks !== "") m.set(r.learning_area, Number(r.marks));
  });
  return m;
}

function markVal(map, la) {
  return map.has(la) ? map.get(la) : null;
}

function sumParts(a, b) {
  if (a == null || b == null || a === "X" || a === "Y" || b === "X" || b === "Y") return null;
  return Math.round((Number(a) + Number(b)) * 10) / 10;
}

function csvExpectedParts(row) {
  const out = new Map();
  const set = (la, cell) => {
    if (cell.type === "number") out.set(la, cell.value);
    else if (cell.type === "x") out.set(la, "X");
  };
  set("English Grammar", row.grm);
  set("English Reading", row.read);
  set("Kiswahili Lugha", row.lug);
  set("Kiswahili Kusoma", row.kus);
  set("Indigenous Language Activities", row.ind);
  set("Mathematical Activities", row.maths);
  set("Integrated Learning Activities", row.ila);

  const grm = row.grm.type === "number" ? row.grm.value : null;
  const read = row.read.type === "number" ? row.read.value : null;
  const lug = row.lug.type === "number" ? row.lug.value : null;
  const kus = row.kus.type === "number" ? row.kus.value : null;

  if (grm == null && read == null && row.tot.type === "number") {
    out.set("English Literature", row.tot.value);
  } else if (grm == null && read == null && row.tot.type === "x") {
    out.set("English Literature", "X");
  }
  if (lug == null && kus == null && row.jumla.type === "number") {
    out.set("Kiswahili Jumla", row.jumla.value);
  } else if (lug == null && kus == null && row.jumla.type === "x") {
    out.set("Kiswahili Jumla", "X");
  }
  return out;
}

async function loadLearnerIndex(institutionId) {
  const rows = await query(
    `SELECT id, full_name, form_name, admission_number, grade, stream
     FROM learners WHERE institution_id=?`,
    [institutionId]
  ).catch(() => []);
  const byAdm = new Map();
  const byNameStream = new Map();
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
    }
    byNameStream.set(`${norm(rec.full_name)}|${norm(rec.stream)}`, rec);
  }
  return { byAdm, byNameStream };
}

function resolveLearner(row, index) {
  const adm = String(row.admission || "").trim().toUpperCase();
  if (adm) {
    if (index.byAdm.has(adm)) return index.byAdm.get(adm);
    const key = adm.replace(/^LIN-/i, "");
    if (index.byAdm.has(key)) return index.byAdm.get(key);
  }
  const nk = `${norm(row.name)}|${norm(row.stream)}`;
  return index.byNameStream.get(nk) || null;
}

function detectCompositeIssues(dbMap, grade, csvParts, csvRow) {
  const issues = [];
  const grm = markVal(dbMap, "English Grammar");
  const read = markVal(dbMap, "English Reading");
  const lug = markVal(dbMap, "Kiswahili Lugha");
  const kus = markVal(dbMap, "Kiswahili Kusoma");
  const derivedTot = sumParts(grm, read);
  const derivedJum = sumParts(lug, kus);

  if (csvRow) {
    const litEmpty = csvRow.grm.type === "empty" && csvRow.read.type === "empty" && csvRow.tot.type === "empty";
    const kisEmpty = csvRow.lug.type === "empty" && csvRow.kus.type === "empty" && csvRow.jumla.type === "empty";
    if (litEmpty) {
      for (const la of [...PARENT_LAS.literacy, "English Grammar", "English Reading"]) {
        const v = markVal(dbMap, la);
        if (v != null) issues.push({ type: "csv_orphan_literacy", la, stored: v });
      }
    }
    if (kisEmpty) {
      for (const la of [...PARENT_LAS.kiswahili, "Kiswahili Lugha", "Kiswahili Kusoma"]) {
        const v = markVal(dbMap, la);
        if (v != null) issues.push({ type: "csv_orphan_kiswahili", la, stored: v });
      }
    }
    const csvTotalOnlyLit = csvRow.grm.type === "empty" && csvRow.read.type === "empty" && csvRow.tot.type === "number";
    if (csvTotalOnlyLit && (typeof grm === "number" || typeof read === "number")) {
      issues.push({
        type: "csv_total_only_phantom_parts",
        group: "literacy",
        grm,
        read,
        tot: csvRow.tot.value
      });
    }
    const csvTotalOnlyKis = csvRow.lug.type === "empty" && csvRow.kus.type === "empty" && csvRow.jumla.type === "number";
    if (csvTotalOnlyKis && (typeof lug === "number" || typeof kus === "number")) {
      issues.push({
        type: "csv_total_only_phantom_parts",
        group: "kiswahili",
        lug,
        kus,
        jumla: csvRow.jumla.value
      });
    }
  }

  if (typeof grm === "number" && typeof read === "number" && grm === read) {
    const litTot = markVal(dbMap, "English Literature");
    const csvHasLitParts = csvRow && csvRow.grm.type === "number" && csvRow.read.type === "number";
    if (!csvHasLitParts && typeof litTot === "number" && Math.abs(grm + read - litTot) < 0.05) {
      issues.push({ type: "even_split_phantom_parts", group: "literacy", grm, read, tot: litTot });
    }
  }
  if (typeof lug === "number" && typeof kus === "number" && lug === kus) {
    const kisTot = markVal(dbMap, "Kiswahili Jumla");
    const csvHasKisParts = csvRow && csvRow.lug.type === "number" && csvRow.kus.type === "number";
    if (!csvHasKisParts && typeof kisTot === "number" && Math.abs(lug + kus - kisTot) < 0.05) {
      issues.push({ type: "even_split_phantom_parts", group: "kiswahili", lug, kus, jumla: kisTot });
    }
  }

  for (const la of PARENT_LAS.literacy) {
    const v = markVal(dbMap, la);
    if (typeof v === "number" && derivedTot != null && Math.abs(v - derivedTot) > 0.05) {
      issues.push({
        type: "phantom_literacy_total",
        field: la,
        stored: v,
        derived_from_parts: derivedTot,
        parts: { grm, read }
      });
    }
  }
  for (const la of PARENT_LAS.kiswahili) {
    const v = markVal(dbMap, la);
    if (typeof v === "number" && derivedJum != null && Math.abs(v - derivedJum) > 0.05) {
      issues.push({
        type: "phantom_kiswahili_total",
        field: la,
        stored: v,
        derived_from_parts: derivedJum,
        parts: { lug, kus }
      });
    }
  }

  if (typeof grm === "number" && typeof read === "number" && grm === read && grm === 100) {
    issues.push({ type: "phantom_equal_parts_100", group: "literacy", grm, read });
  }
  if (typeof lug === "number" && typeof kus === "number" && lug === kus && lug === 100) {
    issues.push({ type: "phantom_equal_parts_100", group: "kiswahili", lug, kus });
  }

  const marksObj = {};
  dbMap.forEach((v, la) => { marksObj[la] = v; });
  const meritRow = buildJoelMeritRow(marksObj, grade);
  for (const cell of meritRow.cells || []) {
    if (!cell.isTotal) continue;
    const group = cell.groupLabel;
    if (group === "LITERACY" && derivedTot != null && typeof cell.value === "number") {
      if (Math.abs(cell.value - capMark(derivedTot)) > 0.05 && cell.value > 100) {
        issues.push({
          type: "merit_tot_over_max",
          group,
          displayed: cell.value,
          expected: capMark(derivedTot),
          parts: { grm, read }
        });
      }
    }
    if (group === "KIS ACT" && derivedJum != null && typeof cell.value === "number") {
      if (Math.abs(cell.value - capMark(derivedJum)) > 0.05 && cell.value > 100) {
        issues.push({
          type: "merit_jumla_over_max",
          group,
          displayed: cell.value,
          expected: capMark(derivedJum),
          parts: { lug, kus }
        });
      }
    }
  }

  for (const [la, expected] of csvParts.entries()) {
    const cur = markVal(dbMap, la);
    if (expected === "X") {
      if (cur != null && cur !== "X" && cur !== "Y") {
        issues.push({ type: "csv_mismatch", la, db: cur, csv: expected });
      }
      continue;
    }
    if (typeof expected === "number") {
      if (typeof cur !== "number" || Math.abs(cur - expected) > 0.05) {
        issues.push({ type: "csv_mismatch", la, db: cur, csv: expected });
      }
    }
  }

  dbMap.forEach((v, la) => {
    if (typeof v === "number" && v > 100) {
      issues.push({ type: "mark_over_max", la, stored: v, capped: Math.min(100, v) });
    }
  });

  return issues;
}

async function upsertMark(institutionId, batchId, learnerId, regId, la, val) {
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code), entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [
      institutionId, batchId, learnerId, regId, la,
      val === "X" ? null : val,
      val === "X" ? "X" : null,
      USER_ID, "entered",
      JSON.stringify({ source: "audit-g123-composite-marks-joel", batch_number: BATCH_NO })
    ]
  );
}

async function deleteMark(institutionId, batchId, learnerId, la) {
  await query(
    `DELETE FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?`,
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
    [
      institutionId, batchId, learner.id, learner.full_name, learner.admission_number,
      learner.grade, learner.stream, "registered", 1
    ]
  ).catch(() => null);
  return Number(res?.insertId || 0);
}

async function main() {
  if (!fs.existsSync(CSV_PATH)) {
    console.error(`CSV not found: ${CSV_PATH}`);
    process.exit(1);
  }

  const batchRows = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, BATCH_NO]
  );
  if (!batchRows.length) {
    console.error("Batch not found:", BATCH_NO);
    process.exit(1);
  }
  const batchId = Number(batchRows[0].id);

  const csvRows = readCsvRows(CSV_PATH);
  const index = await loadLearnerIndex(JOEL_INST);
  const report = {
    batch: BATCH_NO,
    batch_id: batchId,
    mode: MODE,
    dry_run: DRY_RUN,
    csv_path: CSV_PATH,
    grades: ["Grade 1", "Grade 2", "Grade 3"],
    learners_audited: 0,
    learners_with_issues: 0,
    corrections: [],
    summary_by_type: {},
    not_found: []
  };

  for (const row of csvRows) {
    const learner = resolveLearner(row, index);
    if (!learner) {
      report.not_found.push({ grade: row.grade, stream: row.stream, name: row.name, admission: row.admission });
      continue;
    }

    report.learners_audited += 1;
    const csvParts = csvExpectedParts(row);
    const dbRows = await query(
      `SELECT learning_area, marks, special_code FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [JOEL_INST, batchId, learner.id]
    ).catch(() => []);
    const dbMap = dbMarkMap(dbRows);
    const issues = detectCompositeIssues(dbMap, row.grade, csvParts, row);
    if (!issues.length) continue;

    report.learners_with_issues += 1;
    const fixes = [];

    if (MODE === "fix" || MODE === "restore") {
      const regId = DRY_RUN ? 0 : await ensureReg(JOEL_INST, batchId, learner);

      for (const issue of issues) {
        if (issue.type === "mark_over_max") {
          if (!DRY_RUN) await upsertMark(JOEL_INST, batchId, learner.id, regId, issue.la, issue.capped);
          fixes.push({ action: "cap-mark", la: issue.la, from: issue.stored, to: issue.capped });
        }
        if (issue.type === "csv_orphan_literacy" || issue.type === "csv_orphan_kiswahili") {
          if (!DRY_RUN) await deleteMark(JOEL_INST, batchId, learner.id, issue.la);
          fixes.push({ action: "delete-csv-orphan", la: issue.la, from: issue.stored, to: null });
        }
        if (issue.type === "even_split_phantom_parts") {
          if (issue.group === "literacy") {
            if (!DRY_RUN) {
              await deleteMark(JOEL_INST, batchId, learner.id, "English Grammar");
              await deleteMark(JOEL_INST, batchId, learner.id, "English Reading");
            }
            fixes.push({ action: "delete-even-split-parts", group: "literacy", grm: issue.grm, read: issue.read });
          }
          if (issue.group === "kiswahili") {
            if (!DRY_RUN) {
              await deleteMark(JOEL_INST, batchId, learner.id, "Kiswahili Lugha");
              await deleteMark(JOEL_INST, batchId, learner.id, "Kiswahili Kusoma");
            }
            fixes.push({ action: "delete-even-split-parts", group: "kiswahili", lug: issue.lug, kus: issue.kus });
          }
        }
        if (issue.type === "csv_total_only_phantom_parts") {
          if (issue.group === "literacy") {
            if (!DRY_RUN) {
              await deleteMark(JOEL_INST, batchId, learner.id, "English Grammar");
              await deleteMark(JOEL_INST, batchId, learner.id, "English Reading");
            }
            fixes.push({ action: "delete-total-only-parts", group: "literacy" });
          }
          if (issue.group === "kiswahili") {
            if (!DRY_RUN) {
              await deleteMark(JOEL_INST, batchId, learner.id, "Kiswahili Lugha");
              await deleteMark(JOEL_INST, batchId, learner.id, "Kiswahili Kusoma");
            }
            fixes.push({ action: "delete-total-only-parts", group: "kiswahili" });
          }
        }
        if (issue.type === "phantom_literacy_total" && typeof issue.derived_from_parts === "number") {
          const capped = capMark(issue.derived_from_parts);
          if (!DRY_RUN) await upsertMark(JOEL_INST, batchId, learner.id, regId, "English Literature", capped);
          fixes.push({ action: "upsert-phantom-tot", la: "English Literature", from: issue.stored, to: capped });
          for (const alias of PARENT_LAS.literacy) {
            if (alias !== "English Literature" && dbMap.has(alias)) {
              if (!DRY_RUN) await deleteMark(JOEL_INST, batchId, learner.id, alias);
              fixes.push({ action: "delete-phantom-alias", la: alias, from: dbMap.get(alias), to: null });
            }
          }
        }
        if (issue.type === "phantom_kiswahili_total" && typeof issue.derived_from_parts === "number") {
          const capped = capMark(issue.derived_from_parts);
          if (!DRY_RUN) await upsertMark(JOEL_INST, batchId, learner.id, regId, "Kiswahili Jumla", capped);
          fixes.push({ action: "upsert-phantom-jumla", la: "Kiswahili Jumla", from: issue.stored, to: capped });
          for (const alias of PARENT_LAS.kiswahili) {
            if (alias !== "Kiswahili Jumla" && dbMap.has(alias)) {
              if (!DRY_RUN) await deleteMark(JOEL_INST, batchId, learner.id, alias);
              fixes.push({ action: "delete-phantom-alias", la: alias, from: dbMap.get(alias), to: null });
            }
          }
        }
      }

      for (const [la, val] of csvParts.entries()) {
        const cur = markVal(dbMap, la);
        const same = (val === "X" && cur === "X") || (typeof val === "number" && typeof cur === "number" && Math.abs(cur - val) < 0.05);
        if (same) continue;
        if (!DRY_RUN) await upsertMark(JOEL_INST, batchId, learner.id, regId, la, val);
        fixes.push({ action: "upsert", la, from: cur, to: val });
      }

      for (const la of [...PARENT_LAS.literacy, ...PARENT_LAS.kiswahili]) {
        if (!dbMap.has(la)) continue;
        const grm = markVal(dbMap, "English Grammar");
        const read = markVal(dbMap, "English Reading");
        const lug = markVal(dbMap, "Kiswahili Lugha");
        const kus = markVal(dbMap, "Kiswahili Kusoma");
        const isLitParent = PARENT_LAS.literacy.includes(la);
        const isKisParent = PARENT_LAS.kiswahili.includes(la);
        let shouldDelete = false;
        if (isLitParent && sumParts(grm, read) != null) {
          const derived = sumParts(grm, read);
          if (typeof dbMap.get(la) === "number" && Math.abs(dbMap.get(la) - derived) > 0.05) shouldDelete = true;
        }
        if (isKisParent && sumParts(lug, kus) != null) {
          const derived = sumParts(lug, kus);
          if (typeof dbMap.get(la) === "number" && Math.abs(dbMap.get(la) - derived) > 0.05) shouldDelete = true;
        }
        if (shouldDelete) {
          if (!DRY_RUN) await deleteMark(JOEL_INST, batchId, learner.id, la);
          fixes.push({ action: "delete-phantom-parent", la, from: dbMap.get(la), to: null });
        }
      }
    }

    issues.forEach((issue) => {
      report.summary_by_type[issue.type] = (report.summary_by_type[issue.type] || 0) + 1;
    });

    report.corrections.push({
      learner_id: learner.id,
      name: learner.full_name,
      grade: row.grade,
      stream: row.stream,
      admission: learner.admission_number,
      issues,
      fixes
    });
  }

  if ((MODE === "fix" || MODE === "restore") && !DRY_RUN) {
    console.log("[IMIS] Rebuilding moderation + merit list…");
    await wf.processModeration(query, JOEL_INST, batchId, {}, USER_ID);
    await wf.generateMeritList(query, JOEL_INST, batchId, USER_ID);
    try {
      const meritSvc = require("../src/services/institutionMeritReportService");
      if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
        await meritSvc.invalidateInstitutionMeritReportCache(JOEL_INST);
      }
    } catch (_) { /* ignore */ }
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(report, null, 2));

  console.log("\n=== Grade 1–3 Composite Marks Audit ===");
  console.log(`Batch: ${BATCH_NO} (#${batchId})`);
  console.log(`Mode: ${MODE}${DRY_RUN ? " (dry run)" : ""}`);
  console.log(`Learners audited: ${report.learners_audited}`);
  console.log(`Learners with issues: ${report.learners_with_issues}`);
  console.log("Issue types:", report.summary_by_type);
  console.log(`Report: ${OUT_PATH}`);

  if (report.corrections.length) {
    console.log("\nSample corrections (first 15):");
    report.corrections.slice(0, 15).forEach((c) => {
      console.log(`- ${c.grade} ${c.stream} ${c.name}`);
      c.issues.slice(0, 3).forEach((i) => console.log(`    ${i.type}: ${JSON.stringify(i)}`));
      c.fixes.slice(0, 5).forEach((f) => console.log(`    FIX ${f.action} ${f.la}: ${f.from} → ${f.to}`));
    });
  }

  process.exit(report.learners_with_issues ? 1 : 0);
}

main().catch((err) => {
  console.error("[IMIS] audit-g123 failed:", err.message || err);
  process.exit(1);
});
