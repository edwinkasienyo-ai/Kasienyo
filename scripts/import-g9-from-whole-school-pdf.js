#!/usr/bin/env node
"use strict";
/**
 * Import Grade 9 marks from Whole School Marks PDF export into batch 26-27-02-ET-SEL-001.
 * Usage: node scripts/import-g9-from-whole-school-pdf.js [--pdf=path] [--dry-run]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pdf = require("pdf-parse");
const { query } = require("../src/config/db");
const { normalizeName, GRADE_9_END_TERM_SUBJECTS } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const BATCH_NUMBER = "26-27-02-ET-SEL-001";
const GRADE = "Grade 9";
const DEFAULT_PDF = path.join(process.env.USERPROFILE || "", "Downloads", "MARKS  GRADES 9.pdf");

/** PDF column order → DB learning area names (aliases included). */
const SUBJECT_LA_MAP = {
  "English Grammar": ["English Grammar"],
  "English Composition": ["English Composition"],
  "English Literature": ["English Literature"],
  "Kiswahili Lugha": ["Kiswahili Lugha"],
  "Kiswahili Insha": ["Kiswahili Insha"],
  "Kiswahili Jumla": ["Kiswahili Jumla"],
  "Mathematics": ["Mathematics"],
  "Integrated Science": ["Integrated Science"],
  "Agriculture": ["Agriculture and Nutrition", "Agriculture"],
  "Social Studies": ["Social Studies"],
  "CRE": ["Christian Religious Education Activities", "Religious Education"],
  "Creative Arts": ["Creative Arts and Sports", "Creative Arts"],
  "Pre-Technical Studies": ["Pre-Technical Studies"]
};

const NAME_ALIASES = {
  "BABRA ATIENO": "ABRA ATIENO",
  "BEATRICE ANGEL": "EATRICE ANGEL",
  "BRANNAM BRIGHTON": "BRANAM BRIGHTONE",
  "CHRISPHINE OMONDI": "CHRISPINE OMONDI",
  "CLIDE AMONY": "CLYDE ANTONY",
  "FIDELLIS OMULLO": "FIDELIS OMULO",
  "GRANNIS NYAMBOKI": "GRANIS NYAMBEKI",
  "LEON HENRY OMONDI": "LEON HENRY",
  "PALEK MOU": "PALEK MOU ATEM",
  "VIDAHWHITE AZWINA": "IDAH WHITE",
  "EVMARION AKINYI": "EVY MARION",
  "KOCH NYOK": "KOCH NYOK ABIEM",
  "RANNAM BRIGHTON": "BRANAM BRIGHTONE",
  "NICOLE JACKY ATIENO": "NICOLE ATIENO",
  "NICOLE JACKY": "NICOLE ATIENO",
  "POLICUP OCHIENG": "POLICUP OCHIENG",
  "LEILA PAVINE AKINYI": "LEILA AKINYI",
  "FABRIGRAS OMANDI": "FABRIGAS OMONDI",
  "KEISHIA MINAGI": "KEYSHIA MINAJ",
  "TRACYNE VALINA": "TWAYNE VALINE",
  "KAMENE": "IOLET KAMENE",
  "MITCHELLE KHENDY ODHIAMBO": "MITCHEL KHENDY",
  "AKINYI": "IOLET AKINYI",
  "AGOROL MA": "AGOROT ATEM",
  "AGOROT MOU": "AGOROT ATEM",
  "AVRIL CATE": "AVRIL CATE ACHIENG",
  "ANSELM KISIA": "ANSLEM KIZIA",
  "ANSELM KIZIAH": "ANSLEM KIZIA",
  "EVANCE OSANO": "EVANS OMONDI",
  "PHREZIAH AKINYI": "PHRAIZIA AKINYI",
  "PHRASIA AKINYI": "PHRAIZIA AKINYI",
  "BRANAM BRIGHTONE": "BRANAM BRIGHTONE",
  "PALEK MOU ATEM": "PALEK MOU",
  "EVY MARION AKINYI": "EVY MARION",
  "IVY MARIAN": "EVY MARION",
  "EMANUEL CLOUDE": "EMMANUEL CLAUDE",
  "KEYLA ANIE": "KEILA ANGIE",
  "VIDAHWHITE ASWINA": "VIDAH WHITE",
  "TE AWOIRA": "TEVIA TASHLEY",
  "BOAZ OTIENO": "BOAZ ABIYA",
  "DOREEN OKETCH": "DORINE ATIENO OKEC",
  "LIZI AM": "LIZI ANN",
  "VONRAI VELEAR": "VONIA VEALER",
  "LEILA PAVINE": "LEILA PAVINE AKINYI",
  "KACH NYOK": "KOCH NYOK ABIEM",
  "KEVIN DINDO": "KEVINE OINDO",
  "KEVIN GADO": "KEVINE OINDO",
  "CLEMENT OUMA": "CLEMENT OUMA"
};

function num(v) {
  if (v == null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  if (n < 0 || n > 100) return null;
  return n;
}

function expandMarkToken(token) {
  const digits = String(token || "").replace(/[^\d]/g, "");
  if (!digits) return [];
  const n = Number(digits);
  if (Number.isFinite(n) && n >= 0 && n <= 100) return [n];
  // Only split unpadded 4-digit pairs (e.g. 4733 → 47,33). Padded 0090→90, 0009→9.
  if (digits.length === 4 && !digits.startsWith("0")) {
    const a = Number(digits.slice(0, 2));
    const b = Number(digits.slice(2));
    if (a >= 0 && a <= 100 && b >= 0 && b <= 100) return [a, b];
  }
  return [];
}

function parseMarksTail(tail) {
  const clean = String(tail || "").replace(/\s+/g, "");
  if (!clean) return [];
  const segs = clean.split(".").filter(Boolean);
  const marks = [];
  for (const seg of segs) {
    const d = seg.replace(/[^\d]/g, "");
    if (!d || d === "00") continue;
    if (d.length <= 4) marks.push(Number(d));
    else if (d.length === 6) marks.push(Number(d.slice(0, 4)), Number(d.slice(4)));
    else if (d.length === 5) marks.push(Number(d.slice(0, 3)), Number(d.slice(3)));
    else marks.push(...expandMarkToken(d));
  }
  return marks.filter((n) => Number.isFinite(n) && n >= 0 && n <= 100);
}

function parseMarksUsingAdmission(admissionNumber, marksPart) {
  const clean = String(marksPart || "").replace(/\s+/g, "").toUpperCase();
  const adm = String(admissionNumber || "").trim().toUpperCase();
  if (adm && clean.includes(adm)) {
    return parseMarksTail(clean.slice(clean.indexOf(adm) + adm.length));
  }
  const joc = clean.match(/^(JOC\/G9\/[A-Z]\/\d+)/i);
  if (joc) return parseMarksTail(clean.slice(joc[1].length));
  const lin = clean.match(/^(LIN-\d+)/i);
  if (!lin) return [];
  return parseMarksTail(clean.slice(lin[1].length));
}

function extractRowFromSegment(seg) {
  const streamMatch = seg.match(/Grade\s+9\s+(Blue|Orange|Violet|Yellow)\s*/i);
  if (!streamMatch) return null;
  const stream = streamMatch[1];
  const afterStream = seg.slice(streamMatch.index + streamMatch[0].length);
  const admMatch = afterStream.match(/(LIN-\d+|JOC\/G9\/[A-Z]\/\d+)/i);
  if (!admMatch) return null;
  let name = afterStream.slice(0, admMatch.index).trim().replace(/\s+/g, " ");
  name = name.replace(/^(Blue|Orange|Violet|Yellow)\s*/i, "").trim();
  if (!name) return null;
  const marksPart = afterStream.slice(admMatch.index);
  return { stream, name, marksPart };
}

function parsePdfRows(text) {
  const norm = String(text || "").replace(/\s+/g, " ");
  const segments = norm.split(/(?=(?:\d+\s+)?Grade\s+9\s+(?:Blue|Orange|Violet|Yellow)\s*)/i);
  const seen = new Map();

  for (const seg of segments) {
    const row = extractRowFromSegment(seg);
    if (!row) continue;
    const alias = NAME_ALIASES[normalizeName(row.name)] || row.name;
    const key = `${row.stream}|${normalizeName(alias)}`;
    const prev = seen.get(key);
    if (!prev || String(row.marksPart || "").length > String(prev.marksPart || "").length) {
      seen.set(key, { ...row, name: alias });
    }
  }
  return [...seen.values()];
}

async function resolveBatch() {
  const rows = await query(
    `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL, BATCH_NUMBER]
  );
  if (!rows[0]) throw new Error(`Batch not found: ${BATCH_NUMBER}`);
  return rows[0];
}

async function loadLearners() {
  return query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=? AND status='Active' AND grade=?`,
    [JOEL, GRADE]
  );
}

async function ensureRegistration(batchId, learner, stream) {
  const existing = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [JOEL, batchId, learner.id]
  );
  if (existing[0]?.id) return Number(existing[0].id);

  const bySession = await query(
    `SELECT id, batch_id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? AND session_id=1 LIMIT 1`,
    [JOEL, learner.id]
  );
  if (bySession[0]?.id) {
    await query(
      `UPDATE exam_candidate_registrations SET batch_id=?, grade=?, stream=?, learner_name=?, status='registered', updated_at=NOW()
       WHERE id=? AND institution_id=?`,
      [batchId, GRADE, stream, learner.full_name, bySession[0].id, JOEL]
    );
    return Number(bySession[0].id);
  }

  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [JOEL, batchId, learner.id, learner.full_name, learner.admission_number || "", GRADE, stream, "registered", 1]
  );
  return Number(res.insertId);
}

async function upsertMark(batchId, learnerId, regId, la, marks, dryRun) {
  if (dryRun || marks == null || !Number.isFinite(Number(marks)) || Number(marks) < 0 || Number(marks) > 100) return;
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [
      JOEL, batchId, learnerId, regId, la, marks, null, USER_ID, "entered",
      JSON.stringify({ source: "import-g9-whole-school-pdf", imported_at: new Date().toISOString() })
    ]
  );
}

function subjectMarksFromParsed(marks) {
  const list = Array.isArray(marks) ? marks : [];
  if (list.length < 10) return null;
  const out = {};
  GRADE_9_END_TERM_SUBJECTS.forEach((subj, i) => {
    const v = num(list[i]);
    if (v != null) out[subj] = v;
  });
  return out;
}

function matchLearner(name, stream, pool) {
  const alias = NAME_ALIASES[normalizeName(name)] || name;
  const streamPool = pool.filter(
    (l) => String(l.stream || "").toLowerCase() === String(stream).toLowerCase()
  );
  const learner = matchParsedLearnerToDb({ full_name: alias, stream }, streamPool);
  return learner ? { learner } : null;
}

(async () => {
  const dryRun = process.argv.includes("--dry-run");
  const pdfPath = process.argv.find((a) => a.startsWith("--pdf="))?.split("=").slice(1).join("=")
    || DEFAULT_PDF;
  if (!fs.existsSync(pdfPath)) throw new Error(`PDF not found: ${pdfPath}`);

  console.log(`[IMIS] Parsing PDF: ${pdfPath}`);
  const buf = fs.readFileSync(pdfPath);
  const parsed = await pdf(buf);
  const rows = parsePdfRows(parsed.text);
  console.log(`[IMIS] Parsed ${rows.length} Grade 9 learner rows from PDF`);

  const batch = await resolveBatch();
  const batchId = Number(batch.id);
  console.log(`[IMIS] Target batch #${batchId} ${batch.batch_number} (${dryRun ? "DRY-RUN" : "APPLY"})`);

  const learners = await loadLearners();
  let matched = 0;
  let unmatched = 0;
  let marksWritten = 0;
  const unmatchedNames = [];

  for (const row of rows) {
    const m = matchLearner(row.name, row.stream, learners);
    if (!m?.learner) {
      unmatched += 1;
      unmatchedNames.push(`${row.stream} / ${row.name}`);
      continue;
    }
    matched += 1;
    const learner = m.learner;
    const marks = parseMarksUsingAdmission(learner.admission_number, row.marksPart || "");
    if (!marks.length) {
      unmatched += 1;
      unmatchedNames.push(`${row.stream} / ${row.name} (no marks parsed)`);
      continue;
    }
    if (!dryRun) {
      await query(
        `DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=?`,
        [JOEL, batchId, learner.id]
      );
    }
    const regId = dryRun ? 0 : await ensureRegistration(batchId, learner, row.stream);

    const subjectMarks = subjectMarksFromParsed(marks);
    if (!subjectMarks) continue;
    for (const [subj, val] of Object.entries(subjectMarks)) {
      const las = SUBJECT_LA_MAP[subj] || [subj];
      for (const la of las) {
        await upsertMark(batchId, learner.id, regId, la, val, dryRun);
        marksWritten += 1;
      }
    }
  }

  console.log(`[IMIS] Matched: ${matched}, Unmatched: ${unmatched}, Marks written: ${marksWritten}`);
  if (unmatchedNames.length) {
    console.log("[IMIS] Unmatched (first 20):");
    unmatchedNames.slice(0, 20).forEach((n) => console.log(`  - ${n}`));
  }

  if (!dryRun && marksWritten && !process.argv.includes("--skip-moderation")) {
    console.log("[IMIS] Processing moderation...");
    try {
      const wf = require("../src/services/examWorkflowPipelineService");
      await wf.processModeration(query, JOEL, batchId, { incremental: false }, USER_ID);
      console.log("[IMIS] Generating merit list...");
      await wf.generateMeritList(query, JOEL, batchId, USER_ID);
    } catch (e) {
      console.warn("[IMIS] Moderation/merit skipped (run manually):", e.message);
    }
  }

  if (!dryRun && marksWritten) {
    const verify = await query(
      `SELECT COUNT(*) c FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
      [JOEL, batchId]
    );
    console.log(`[IMIS] VERIFY: ${verify[0].c} G9 mark rows now in production DB on batch #${batchId}`);
  }

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
