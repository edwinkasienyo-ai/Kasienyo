#!/usr/bin/env node
"use strict";

/**
 * Import G1–3 handwritten end-term photo marks into batch 26-27-02-ET-SEL-001.
 * Only writes learning areas present on each learner row (GRA/COM/LUG/INSH/MAT/ENV).
 * Computes English Literature + Kiswahili Jumla when both parts exist.
 *
 * Usage:
 *   node scripts/build-g123-photo-marks.js
 *   node scripts/import-g123-photo-marks-batch83.js --dry-run
 *   node scripts/import-g123-photo-marks-batch83.js
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const { sumComponentParts } = require("../src/services/joelOminoLearningAreaGroups");
const { filterRowByTableColumns } = require("../src/utils/tableColumns");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const BATCH_NUMBER = "26-27-02-ET-SEL-001";
const DATA_FILE = path.join(__dirname, "data", "g123-photo-marks-et2026.json");
const REPORT_FILE = path.join(__dirname, "..", "reports", "g123-photo-import-report.json");

const LA = {
  gra: "English Grammar",
  com: "English Reading",
  engTot: "English Literature",
  lug: "Kiswahili Lugha",
  insh: "Kiswahili Kusoma",
  kisTot: "Kiswahili Jumla",
  mat: "Mathematical Activities",
  env: "Environmental Activities"
};

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}

const DRY_RUN = process.argv.includes("--dry-run");
const SECTION_FILTER = arg("--section");

function numOrNull(v) {
  if (v == null || v === "" || v === "*") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : null;
}

function titleCaseName(name) {
  return String(name || "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function tokens(name) {
  return normalizeName(name).split(/\s+/).filter((t) => t.length > 1);
}

function scoreNameMatch(want, cand) {
  const a = tokens(want);
  const b = tokens(cand);
  if (!a.length || !b.length) return 0;
  if (normalizeName(want) === normalizeName(cand)) return 1;
  const set = new Set(a);
  let shared = 0;
  b.forEach((t) => { if (set.has(t)) shared += 1; });
  let score = shared / Math.max(a.length, b.length);
  if (a[a.length - 1] === b[b.length - 1]) score += 0.15;
  if (a[0] === b[0]) score += 0.05;
  return Math.min(1, score);
}

function filterPool(all, grade, stream) {
  return all.filter((l) => {
    const g = l.grade || l.form_name || "";
    if (g !== grade) return false;
    return String(l.stream || "").toLowerCase() === String(stream).toLowerCase();
  });
}

function matchLearner(name, grade, stream, pool) {
  const parsed = { full_name: name, grade, stream };
  let exact = matchParsedLearnerToDb(parsed, pool);
  if (exact) return { learner: exact, how: "exact", score: 1 };

  const rev = name.split(/\s+/);
  if (rev.length >= 2) {
    const reversed = `${rev[rev.length - 1]} ${rev.slice(0, -1).join(" ")}`;
    exact = matchParsedLearnerToDb({ full_name: reversed, grade, stream }, pool);
    if (exact) return { learner: exact, how: "reversed", score: 1 };
  }

  const wantLast = tokens(name).slice(-1)[0];
  let best = null;
  let bestScore = 0;
  for (const l of pool) {
    const candLast = tokens(l.full_name).slice(-1)[0];
    if (wantLast && candLast && wantLast !== candLast) continue;
    let s = scoreNameMatch(name, l.full_name);
    if (String(l.stream || "").toLowerCase() === String(stream).toLowerCase()) s += 0.08;
    if (s > bestScore) {
      bestScore = s;
      best = l;
    }
  }
  if (best && bestScore >= 0.68) return { learner: best, how: "fuzzy", score: bestScore };
  return { learner: null, how: "unmatched", score: bestScore };
}

async function createMissingLearner(institutionId, name, grade, stream) {
  const fullName = titleCaseName(name.replace(/\*+$/, "").trim());
  const tk = normalizeName(name).split(/\s+/).filter(Boolean);
  const gNum = String(grade).replace(/\D/g, "") || "0";
  const streamCode = String(stream || "Blue").charAt(0).toUpperCase();
  const adm = `JOC/G${gNum}/${streamCode}/${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const base = {
    institution_id: institutionId,
    full_name: fullName,
    first_name: titleCaseName(tk[0] || ""),
    middle_name: tk.length > 2 ? titleCaseName(tk.slice(1, -1).join(" ")) : "",
    last_name: titleCaseName(tk[tk.length - 1] || tk[0] || ""),
    admission_number: adm,
    birth_certificate_number: `BC/${adm}`,
    date_of_admission: "2026-01-06",
    grade,
    form_name: grade,
    stream,
    nationality: "Kenyan",
    status: "Active",
    year_joined: 2026,
    term_joined: "Term 1"
  };
  if (DRY_RUN) return { id: 0, full_name: fullName, admission_number: adm, grade, stream, created: true };
  const insertRow = await filterRowByTableColumns("learners", base);
  const cols = Object.keys(insertRow);
  const res = await query(
    `INSERT INTO learners (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => insertRow[c])
  );
  return { id: Number(res.insertId), full_name: fullName, admission_number: adm, grade, stream, created: true };
}

async function resolveBatch(institutionId) {
  const rows = await query(
    `SELECT id, batch_number, grade, term, exam_session, academic_year
     FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [institutionId, BATCH_NUMBER]
  );
  if (!rows[0]?.id) throw new Error(`Batch not found: ${BATCH_NUMBER}`);
  return rows[0];
}

async function loadLearners(institutionId) {
  return query(
    `SELECT id, full_name, admission_number, grade, form_name, stream
     FROM learners WHERE institution_id=? AND status='Active'`,
    [institutionId]
  );
}

async function ensureRegistration(institutionId, batchId, learner, grade, stream) {
  const byBatch = await query(
    `SELECT id FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [institutionId, batchId, learner.id]
  );
  if (byBatch[0]?.id) return Number(byBatch[0].id);

  const bySession = await query(
    `SELECT id, batch_id FROM exam_candidate_registrations
     WHERE institution_id=? AND learner_id=? AND session_id=1 LIMIT 1`,
    [institutionId, learner.id]
  );
  if (bySession[0]?.id) {
    const regId = Number(bySession[0].id);
    if (Number(bySession[0].batch_id) !== Number(batchId)) {
      await query(
        `UPDATE exam_candidate_registrations
         SET batch_id=?, grade=?, stream=?, learner_name=?, status='registered', updated_at=NOW()
         WHERE id=? AND institution_id=?`,
        [batchId, grade, stream, learner.full_name, regId, institutionId]
      );
    }
    return regId;
  }

  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [institutionId, batchId, learner.id, learner.full_name, learner.admission_number || "", grade, stream, "registered", 1]
  );
  return Number(res.insertId);
}

async function upsertMark(institutionId, batchId, learnerId, regId, la, marks, meta) {
  if (DRY_RUN || marks == null) return;
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [
      institutionId, batchId, learnerId, regId, la, marks, null, USER_ID, "entered",
      JSON.stringify({ source: "import-g123-photo-marks-batch83", ...meta })
    ]
  );
}

function learnerMarksFromRow(row) {
  const out = {};
  const gra = numOrNull(row.gra);
  const com = numOrNull(row.com);
  const lug = numOrNull(row.lug);
  const insh = numOrNull(row.insh);
  const mat = numOrNull(row.mat);
  const env = numOrNull(row.env);
  if (gra != null) out[LA.gra] = gra;
  if (com != null) out[LA.com] = com;
  if (lug != null) out[LA.lug] = lug;
  if (insh != null) out[LA.insh] = insh;
  if (mat != null) out[LA.mat] = mat;
  if (env != null) out[LA.env] = env;
  if (gra != null && com != null) {
    const tot = sumComponentParts([gra, com]);
    if (tot != null && tot <= 100) out[LA.engTot] = tot;
  }
  if (lug != null && insh != null) {
    const jum = sumComponentParts([lug, insh]);
    if (jum != null && jum <= 100) out[LA.kisTot] = jum;
  }
  return out;
}

function sectionKey(sec) {
  return `${sec.grade} / ${sec.stream}`;
}

async function importSection(sec, ctx) {
  const { institutionId, batchId, allLearners } = ctx;
  const pool = filterPool(allLearners, sec.grade, sec.stream);
  const seenNames = new Set();
  const summary = {
    section: sectionKey(sec),
    grade: sec.grade,
    stream: sec.stream,
    photo_rows: sec.learners.length,
    unique_sheet_names: 0,
    matched: 0,
    fuzzy: 0,
    created: [],
    unmatched: [],
    duplicates_skipped: [],
    learners: []
  };

  for (const row of sec.learners) {
    const sheetName = String(row.name || "").replace(/\*+$/, "").trim();
    const norm = normalizeName(sheetName);
    if (!norm) continue;
    if (seenNames.has(norm)) {
      summary.duplicates_skipped.push(sheetName);
      continue;
    }
    seenNames.add(norm);
    summary.unique_sheet_names += 1;

    let m = matchLearner(sheetName, sec.grade, sec.stream, pool);
    let learner = m.learner;
    if (!learner && !process.argv.includes("--no-create")) {
      learner = await createMissingLearner(institutionId, sheetName, sec.grade, sec.stream);
      pool.push(learner);
      summary.created.push({ sheet: sheetName, db: learner.full_name, id: learner.id });
      m = { how: "created", score: 1 };
    } else if (!learner) {
      summary.unmatched.push({ name: sheetName, best_score: Math.round((m.score || 0) * 100) / 100 });
      continue;
    }

    if (m.how === "fuzzy" || m.how === "reversed") summary.fuzzy += 1;
    summary.matched += 1;

    const marksMap = learnerMarksFromRow(row);
    const regId = DRY_RUN ? 0 : await ensureRegistration(institutionId, batchId, learner, sec.grade, sec.stream);
    const meta = { section: sectionKey(sec), sheet_name: sheetName, db_name: learner.full_name, match: m.how };
    let written = 0;
    for (const [la, val] of Object.entries(marksMap)) {
      await upsertMark(institutionId, batchId, learner.id, regId, la, val, meta);
      written += 1;
    }
    summary.learners.push({
      sheet_name: sheetName,
      db_name: learner.full_name,
      learner_id: learner.id,
      match: m.how,
      marks: marksMap,
      fields_written: written
    });
  }
  return summary;
}

async function main() {
  if (!fs.existsSync(DATA_FILE)) {
    throw new Error(`Missing ${DATA_FILE} — run node scripts/build-g123-photo-marks.js first`);
  }
  const payload = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  const batch = await resolveBatch(JOEL_INST);
  const allLearners = await loadLearners(JOEL_INST);
  const ctx = { institutionId: JOEL_INST, batchId: batch.id, allLearners };
  const sections = payload.sections.filter((s) => !SECTION_FILTER || sectionKey(s) === SECTION_FILTER);
  const report = {
    batch: BATCH_NUMBER,
    batch_id: batch.id,
    dry_run: DRY_RUN,
    imported_at: new Date().toISOString(),
    sections: []
  };

  for (const sec of sections) {
    report.sections.push(await importSection(sec, ctx));
  }

  if (!DRY_RUN && !process.argv.includes("--skip-moderation")) {
    await wf.processModeration(query, JOEL_INST, batch.id, {}, USER_ID);
    if (typeof wf.regenerateMeritFromModeration === "function") {
      await wf.regenerateMeritFromModeration(query, JOEL_INST, batch.id, USER_ID).catch(() => null);
    } else {
      await wf.generateMeritList(query, JOEL_INST, batch.id, USER_ID).catch(() => null);
    }
  }

  fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  console.log(`\n=== G1–3 photo import (${DRY_RUN ? "DRY RUN" : "APPLIED"}) ===`);
  for (const s of report.sections) {
    console.log(`\n${s.section}: ${s.unique_sheet_names} learners, matched ${s.matched}, created ${s.created.length}, fuzzy ${s.fuzzy}`);
    if (s.created.length) {
      console.log("  NEW:", s.created.map((c) => c.db).join("; "));
    }
    if (s.unmatched.length) {
      console.log("  UNMATCHED:", s.unmatched.map((u) => u.name).join("; "));
    }
    if (s.duplicates_skipped.length) {
      console.log("  DUP SKIP:", s.duplicates_skipped.join("; "));
    }
  }
  console.log(`\nReport: ${REPORT_FILE}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
