#!/usr/bin/env node
"use strict";

/**
 * One-time import: Grade 1 English (Literacy) + Kiswahili marks from IMIS marks-entry PDF exports
 * into batch 26-27-02-MT-ALL-001 for Joel Omino Comprehensive School.
 *
 * Usage:
 *   node scripts/import-grade1-en-kis-marks.js --parse-only
 *   node scripts/import-grade1-en-kis-marks.js --dry-run
 *   node scripts/import-grade1-en-kis-marks.js
 *   node scripts/import-grade1-en-kis-marks.js --english-pdf="..." --kiswahili-pdf="..."
 *
 * Env: DB_* / dotenv, JOEL_OMINO_INSTITUTION_ID (default 3), IMIS_SYSTEM_USER_ID (default 1)
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pdf = require("pdf-parse");
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const g1 = require("./grade1-en-kis-import-helpers");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const BATCH_NUMBER = String(process.env.IMIS_IMPORT_BATCH || "26-27-02-MT-ALL-001").trim();
const GRADE = "Grade 1";

const DEFAULT_EN_PDF = process.env.GRADE1_EN_PDF
  || "C:/Users/PSC-0013/Downloads/gramma grade 1.pdf";
const DEFAULT_KIS_PDF = process.env.GRADE1_KIS_PDF
  || "C:/Users/PSC-0013/Downloads/kiswahili GRADE 1.pdf";

const EN_COMPONENTS = [
  { key: "GRM", la: "English Grammar" },
  { key: "READ", la: "English Reading" },
  { key: "TOT", la: "English Literature" }
];
const KIS_COMPONENTS = [
  { key: "LUG", la: "Kiswahili Lugha" },
  { key: "KUS", la: "Kiswahili Kusoma" },
  { key: "Jumla", la: "Kiswahili Jumla" }
];

const ENTERED_BY = /(?:FELISTER DADI|JOHN ONYANGO|JESINTER APIYO|JOHN ONYAN)$/i;
const SKIP_LINE = /^(No\.|Grade|Adm|GRM|READ|TOT|LUG|KUS|JOEL OMINO|Batch:|Scope:|Entered By|MARKS ENTRY)/i;

function argValue(flag) {
  const hit = process.argv.find((a) => a.startsWith(`${flag}=`));
  return hit ? hit.split("=").slice(1).join("=") : "";
}

function normalizeName(name) {
  return String(name || "")
    .replace(/\s+/g, " ")
    .replace(/[^A-Z0-9\s\-']/gi, "")
    .trim()
    .toUpperCase();
}

function titleCaseStream(s) {
  const lower = String(s || "").toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** Join broken PDF lines into one row string per learner without merging rows. */
function preprocessMarksEntryRows(raw) {
  const lines = String(raw || "")
    .replace(/\r/g, "")
    .replace(/\u2014|\u2013/g, "-")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

  const rows = [];
  let pending = "";

  const pushPending = () => {
    if (!pending) return;
    rows.push(pending.replace(/\s+/g, " ").trim());
    pending = "";
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (SKIP_LINE.test(line)) continue;
    if (/^GRADE 1-(ORANGE|YELLOW|VIOLET|BLUE)/i.test(line)) continue;
    if (/^Grade$/i.test(line) && /^1$/i.test(lines[i + 1] || "")) {
      i += 1;
      continue;
    }
    if (/^\d+$/.test(line) && line.length <= 3) continue;

    if (/^(Orange|Yellow|Violet|Blue)/i.test(line)) {
      pushPending();
      pending = line;
      if (/LIN-[\dX]+/i.test(pending)) {
        pushPending();
      }
      continue;
    }

    if (!pending) continue;
    pending += ` ${line}`;
    if (/LIN-[\dX]+/i.test(pending)) {
      pushPending();
    }
  }
  pushPending();
  return rows;
}

function parseMarksTail(tailDigits, components) {
  const out = {};
  if (!tailDigits) return out;
  if (/^X$/i.test(tailDigits)) {
    out[components[components.length - 1].key] = "X";
    return out;
  }
  const pairs = [];
  let rest = tailDigits.replace(/X$/i, "");
  while (rest.length >= 2) {
    pairs.push(Number.parseInt(rest.slice(0, 2), 10));
    rest = rest.slice(2);
  }
  if (!pairs.length) return out;
  if (pairs.some((n) => Number.isNaN(n) || n < 0 || n > 100)) return out;

  if (pairs.length === 1) {
    out[components[components.length - 1].key] = pairs[0];
    return out;
  }
  components.forEach((comp, idx) => {
    if (pairs[idx] != null) out[comp.key] = pairs[idx];
  });
  return out;
}

function splitAdmAndTail(rawDigits, admNo) {
  const admDigits = String(admNo || "").replace(/^LIN-/i, "");
  const digits = String(rawDigits || "").replace(/X$/i, (m) => m);
  const hasX = /X$/i.test(String(rawDigits || ""));
  if (!admDigits || !digits.startsWith(admDigits)) {
    return { admDigits: digits, tail: "", hasX };
  }
  return {
    admDigits,
    tail: digits.slice(admDigits.length) + (hasX ? "X" : ""),
    hasX
  };
}

function parseMarksEntryPdf(text, subjectType) {
  const components = subjectType === "english" ? EN_COMPONENTS : KIS_COMPONENTS;
  const rawRows = preprocessMarksEntryRows(text);
  const rows = [];
  rawRows.forEach((line) => {
    const m = line.match(/^(Orange|Yellow|Violet|Blue)(.+?)LIN-([\d]+X?)(?:\s*(FELISTER DADI|JOHN ONYANGO|JESINTER APIYO|JOHN ONYAN))?$/i);
    if (!m) return;
    const name = normalizeName(m[2]);
    if (!name || name.length < 3) return;
    rows.push({
      stream: titleCaseStream(m[1]),
      name,
      digit_blob: String(m[3] || ""),
      components,
      subject_type: subjectType
    });
  });
  return rows;
}

async function readPdf(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`PDF not found: ${filePath}`);
  }
  const buf = fs.readFileSync(filePath);
  const data = await pdf(buf);
  return { text: data.text || "", pages: data.numpages || 0, path: filePath };
}

function findLearnerByAdmDigits(digitBlob, learnerByAdm) {
  const digits = String(digitBlob || "").replace(/X$/i, "");
  let best = null;
  for (let len = Math.min(6, digits.length); len >= 4; len -= 1) {
    const prefix = digits.slice(0, len);
    const hit = learnerByAdm.get(`LIN-${prefix}`) || learnerByAdm.get(prefix);
    if (hit) {
      best = { learner: hit, admNo: hit.admission_number, admLen: len };
      break;
    }
  }
  return best;
}

function resolveMarksForRow(row, learnerByName, learnerByAdm, allLearners) {
  const nameKey = normalizeName(row.name);
  let learner = null;
  let admNo = "";

  const byAdm = findLearnerByAdmDigits(row.digit_blob, learnerByAdm);
  if (byAdm) {
    learner = byAdm.learner;
    admNo = byAdm.admNo;
  }

  if (!learner) {
    learner = learnerByName.get(nameKey);
    if (learner) admNo = learner.admission_number || "";
  }

  if (!learner && Array.isArray(allLearners) && allLearners.length) {
    const fuzzy = g1.findLearnerFuzzy(row.name, row.stream, allLearners, normalizeName);
    if (fuzzy?.learner) {
      learner = g1.learnerRecordFromRow(fuzzy.learner, GRADE);
      admNo = learner.admission_number || admNo;
      g1.registerLearnerMaps(learner, learnerByName, learnerByAdm, normalizeName);
    }
  }

  let tail = "";
  const digits = String(row.digit_blob || "");
  const hasX = /X$/i.test(digits);
  const numeric = digits.replace(/X$/i, "");
  const admDigits = String(admNo || "").replace(/^LIN-/i, "");

  if (admDigits && numeric.startsWith(admDigits)) {
    tail = numeric.slice(admDigits.length) + (hasX ? "X" : "");
  } else if (byAdm?.admLen) {
    tail = numeric.slice(byAdm.admLen) + (hasX ? "X" : "");
  } else {
    for (let len = Math.min(6, numeric.length); len >= 4; len -= 1) {
      const prefix = numeric.slice(0, len);
      const hit = learnerByAdm.get(`LIN-${prefix}`) || learnerByAdm.get(prefix);
      if (hit) {
        if (!learner) {
          learner = hit;
          admNo = hit.admission_number || `LIN-${prefix}`;
          g1.registerLearnerMaps(g1.learnerRecordFromRow(learner, GRADE), learnerByName, learnerByAdm, normalizeName);
        }
        tail = numeric.slice(len) + (hasX ? "X" : "");
        break;
      }
    }
  }

  const marks = parseMarksTail(tail, row.components);
  return { learner, admNo, marks, nameKey };
}

function marksToLearningAreas(marks, components) {
  const items = [];
  components.forEach((comp) => {
    const val = marks[comp.key];
    if (val == null || val === "") return;
    if (val === "X" || val === "Y") {
      items.push({ learning_area: comp.la, special_code: String(val).toUpperCase(), marks: null });
    } else {
      items.push({ learning_area: comp.la, marks: Number(val), special_code: null });
    }
  });
  return items;
}

/** TOT/Jumla-only rows stay as totals — do not fabricate GRM/READ/LUG/KUS parts. */
function splitCompositeTotalsOnly(marksMap) {
  return { ...(marksMap || {}) };
}

async function loadLearnerMaps(institutionId) {
  return g1.loadLearnerMaps(institutionId, normalizeName);
}

async function resolveBatchId(institutionId) {
  const rows = await query(
    `SELECT id, batch_number, grade, status FROM exam_batch_numbers
     WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [institutionId, BATCH_NUMBER]
  ).catch(() => []);
  if (!rows[0]?.id) {
    throw new Error(`Batch not found: ${BATCH_NUMBER} (institution ${institutionId})`);
  }
  return rows[0];
}

async function loadExistingMarks(institutionId, batchId, learnerIds) {
  if (!learnerIds.length) return new Map();
  const placeholders = learnerIds.map(() => "?").join(",");
  const rows = await query(
    `SELECT learner_id, learning_area, marks, special_code
     FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learner_id IN (${placeholders})`,
    [institutionId, batchId, ...learnerIds]
  ).catch(() => []);
  const map = new Map();
  rows.forEach((r) => {
    const key = `${r.learner_id}|${r.learning_area}`;
    map.set(key, r);
  });
  return map;
}

async function ensureNominalRegistration(institutionId, batchId, learner) {
  const existing = await query(
    `SELECT id FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [institutionId, batchId, learner.learner_id]
  ).catch(() => []);
  if (existing[0]?.id) return Number(existing[0].id);

  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      institutionId,
      batchId,
      learner.learner_id,
      learner.full_name,
      learner.admission_number,
      learner.grade || GRADE,
      learner.stream,
      "registered",
      1
    ]
  ).catch(() => null);
  return Number(res?.insertId || 0);
}

async function upsertMarkRow(institutionId, batchId, learner, regId, laItem, dryRun) {
  if (dryRun) {
    return { action: "dry_run", learning_area: laItem.learning_area };
  }
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code), entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [
      institutionId,
      batchId,
      learner.learner_id,
      regId,
      laItem.learning_area,
      laItem.marks,
      laItem.special_code,
      USER_ID,
      "entered",
      JSON.stringify({ source: "import-grade1-en-kis-marks", batch_number: BATCH_NUMBER })
    ]
  );
  return { action: "saved", learning_area: laItem.learning_area };
}

async function main() {
  const parseOnly = process.argv.includes("--parse-only");
  const dryRun = process.argv.includes("--dry-run");
  const skipModeration = process.argv.includes("--skip-moderation");
  const englishPdf = g1.resolvePdfPath(process.env.GRADE1_EN_PDF || argValue("--english-pdf"), g1.VPS_EN_PDF, DEFAULT_EN_PDF);
  const kiswahiliPdf = g1.resolvePdfPath(process.env.GRADE1_KIS_PDF || argValue("--kiswahili-pdf"), g1.VPS_KIS_PDF, DEFAULT_KIS_PDF);

  console.log(`[IMIS] Grade 1 EN/KIS import — batch ${BATCH_NUMBER}, institution #${JOEL_INST}`);
  console.log(`[IMIS] English PDF: ${englishPdf}`);
  console.log(`[IMIS] Kiswahili PDF: ${kiswahiliPdf}`);

  const [enPdf, kisPdf] = await Promise.all([readPdf(englishPdf), readPdf(kiswahiliPdf)]);
  const enRows = parseMarksEntryPdf(enPdf.text, "english");
  const kisRows = parseMarksEntryPdf(kisPdf.text, "kiswahili");

  const extraction = {
    english: { pages: enPdf.pages, parsed_rows: enRows.length },
    kiswahili: { pages: kisPdf.pages, parsed_rows: kisRows.length },
    sample_english: enRows.slice(0, 3),
    sample_kiswahili: kisRows.slice(0, 3)
  };
  console.log("\n--- EXTRACTION ---");
  console.log(JSON.stringify(extraction, null, 2));

  const outJson = path.join(__dirname, "data", "grade1-en-kis-parsed.json");
  fs.mkdirSync(path.dirname(outJson), { recursive: true });
  fs.writeFileSync(outJson, JSON.stringify({ extraction, enRows, kisRows }, null, 2));
  console.log(`[IMIS] Parsed JSON: ${outJson}`);

  if (parseOnly) {
    console.log(`\nParse-only complete. English rows: ${enRows.length}, Kiswahili rows: ${kisRows.length}`);
    process.exit(0);
  }

  const batch = await resolveBatchId(JOEL_INST);
  const batchId = Number(batch.id);
  console.log(`\n[IMIS] Batch #${batchId}: ${batch.batch_number} (${batch.grade || "All"})`);

  let { byName, byAdm, total: learnerPool, allLearners } = await loadLearnerMaps(JOEL_INST);
  console.log(`[IMIS] Grade 1 learner pool in DB: ${learnerPool}`);

  const learnerFixes = await g1.ensureImportLearners(
    [...enRows, ...kisRows],
    JOEL_INST,
    byName,
    byAdm,
    allLearners,
    dryRun,
    { normalizeName, resolveMarksForRow, findLearnerByAdmDigits }
  );
  if (learnerFixes.length) {
    console.log(`[IMIS] Learner fixes applied: ${learnerFixes.length}`);
    console.log(JSON.stringify(learnerFixes, null, 2));
    ({ byName, byAdm, total: learnerPool, allLearners } = await loadLearnerMaps(JOEL_INST));
  }

  const report = {
    batch_id: batchId,
    batch_number: BATCH_NUMBER,
    english_updated: 0,
    kiswahili_updated: 0,
    learners_updated: [],
    unmatched_english: [],
    unmatched_kiswahili: [],
    mark_rows_saved: 0,
    errors: [],
    learner_fixes: learnerFixes
  };

  const learnerMarksPlans = new Map();

  function addPlan(subjectType, row, resolved) {
    if (!resolved.learner) {
      if (subjectType === "english") report.unmatched_english.push({ name: row.name, stream: row.stream, digit_blob: row.digit_blob });
      else report.unmatched_kiswahili.push({ name: row.name, stream: row.stream, digit_blob: row.digit_blob });
      return;
    }
    const laItems = marksToLearningAreas(resolved.marks, row.components);
    if (!laItems.length) return;

    const lid = resolved.learner.learner_id;
    if (!learnerMarksPlans.has(lid)) {
      learnerMarksPlans.set(lid, {
        learner: resolved.learner,
        english: [],
        kiswahili: [],
        streams: new Set()
      });
    }
    const plan = learnerMarksPlans.get(lid);
    plan.streams.add(row.stream);
    plan[subjectType].push(...laItems);
  }

  enRows.forEach((row) => addPlan("english", row, resolveMarksForRow(row, byName, byAdm, allLearners)));
  kisRows.forEach((row) => addPlan("kiswahili", row, resolveMarksForRow(row, byName, byAdm, allLearners)));

  const learnerIds = [...learnerMarksPlans.keys()];
  const existingMarks = await loadExistingMarks(JOEL_INST, batchId, learnerIds);

  for (const [learnerId, plan] of learnerMarksPlans.entries()) {
    const regId = dryRun ? 0 : await ensureNominalRegistration(JOEL_INST, batchId, plan.learner);
    const marksMap = {};
    existingMarks.forEach((row, key) => {
      if (!String(key).startsWith(`${learnerId}|`)) return;
      const la = String(key).split("|").slice(1).join("|");
      if (row.special_code) marksMap[la] = row.special_code;
      else if (row.marks != null) marksMap[la] = Number(row.marks);
    });

    const savedLas = [];
    for (const laItem of [...plan.english, ...plan.kiswahili]) {
      try {
        if (!dryRun && !regId) {
          report.errors.push({ learner_id: learnerId, error: "No nominal registration", la: laItem.learning_area });
          continue;
        }
        const result = await upsertMarkRow(JOEL_INST, batchId, plan.learner, regId, laItem, dryRun);
        savedLas.push(laItem.learning_area);
        if (laItem.special_code) marksMap[laItem.learning_area] = laItem.special_code;
        else marksMap[laItem.learning_area] = laItem.marks;
        report.mark_rows_saved += 1;
        if (plan.english.some((x) => x.learning_area === laItem.learning_area)) report.english_updated += 1;
        if (plan.kiswahili.some((x) => x.learning_area === laItem.learning_area)) report.kiswahili_updated += 1;
        void result;
      } catch (err) {
        report.errors.push({
          learner_id: learnerId,
          name: plan.learner.full_name,
          la: laItem.learning_area,
          error: err?.message || String(err)
        });
      }
    }

    const reconciled = splitCompositeTotalsOnly(marksMap, GRADE);
    for (const la of ["English Grammar", "English Reading", "English Literature", "Kiswahili Lugha", "Kiswahili Kusoma", "Kiswahili Jumla"]) {
      const before = marksMap[la];
      const after = reconciled[la];
      if (after == null || after === before) continue;
      if (typeof after !== "number" && after !== "X" && after !== "Y") continue;
      const splitItem = after === "X" || after === "Y"
        ? { learning_area: la, marks: null, special_code: after }
        : { learning_area: la, marks: after, special_code: null };
      if (savedLas.includes(la)) continue;
      try {
        await upsertMarkRow(JOEL_INST, batchId, plan.learner, regId, splitItem, dryRun);
        savedLas.push(la);
        report.mark_rows_saved += 1;
      } catch (err) {
        report.errors.push({ learner_id: learnerId, la, error: err?.message || String(err), phase: "composite_split" });
      }
    }

    if (savedLas.length) {
      report.learners_updated.push({
        learner_id: learnerId,
        name: plan.learner.full_name,
        admission_number: plan.learner.admission_number,
        stream: plan.learner.stream || [...plan.streams][0] || "",
        learning_areas: [...new Set(savedLas)]
      });
    }
  }

  report.english_learners = new Set(report.learners_updated.filter((r) =>
    r.learning_areas.some((la) => /english/i.test(la))
  ).map((r) => r.learner_id)).size;
  report.kiswahili_learners = new Set(report.learners_updated.filter((r) =>
    r.learning_areas.some((la) => /kiswahili/i.test(la))
  ).map((r) => r.learner_id)).size;

  if (!dryRun && report.mark_rows_saved > 0 && !skipModeration) {
    console.log("\n[IMIS] Running moderation (incremental)…");
    report.moderation = await wf.processModeration(query, JOEL_INST, batchId, { incremental: true }, USER_ID);
    console.log("[IMIS] Regenerating merit list…");
    report.merit = await wf.generateMeritList(query, JOEL_INST, batchId, USER_ID).catch((err) => ({
      error: err?.message || String(err)
    }));
  }

  console.log("\n--- IMPORT REPORT ---");
  console.log(`English mark rows written: ${report.english_updated}`);
  console.log(`Kiswahili mark rows written: ${report.kiswahili_updated}`);
  console.log(`Learners with English marks: ${report.english_learners}`);
  console.log(`Learners with Kiswahili marks: ${report.kiswahili_learners}`);
  console.log(`Total learners updated: ${report.learners_updated.length}`);
  console.log(`Total mark rows saved: ${report.mark_rows_saved}`);
  console.log(`Unmatched English: ${report.unmatched_english.length}`);
  console.log(`Unmatched Kiswahili: ${report.unmatched_kiswahili.length}`);
  if (report.unmatched_english.length) {
    console.log("Unmatched English (first 10):", report.unmatched_english.slice(0, 10));
  }
  if (report.unmatched_kiswahili.length) {
    console.log("Unmatched Kiswahili (first 10):", report.unmatched_kiswahili.slice(0, 10));
  }

  console.log("\n--- FIRST 5 LEARNERS UPDATED ---");
  report.learners_updated.slice(0, 5).forEach((row, i) => {
    console.log(`${i + 1}. ${row.name} (${row.admission_number}) [${row.stream}] → ${row.learning_areas.join(", ")}`);
  });

  const reportPath = path.join(__dirname, "data", "grade1-en-kis-import-report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\n[IMIS] Full report: ${reportPath}`);
  if (dryRun) console.log("[IMIS] Dry-run — no DB writes performed.");
  process.exit(report.errors.length ? 1 : 0);
}

main().catch((err) => {
  console.error("[IMIS] Import failed:", err.message || err);
  process.exit(1);
});
