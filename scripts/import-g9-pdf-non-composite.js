#!/usr/bin/env node
"use strict";
/**
 * Import non-composite G9 marks from PDF (Math, Agriculture, SST, CRE, CA, Pre-Tech).
 * Does NOT touch English, Kiswahili, or Integrated Science (photo authority).
 *
 * Usage:
 *   node scripts/import-g9-pdf-non-composite.js --pdf="C:\path\marks photo grade 9.pdf"
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pdf = require("pdf-parse");
const { query } = require("../src/config/db");
const { roundMarkToWhole } = require("../src/utils/markRounding");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const BATCH_NUMBER = "26-27-02-ET-SEL-001";
const GRADE = "Grade 9";
const DEFAULT_PDF = path.join(process.env.USERPROFILE || "", "Downloads", "marks photo grade 9.pdf");

/** PDF column indices (GRADE_9_END_TERM_SUBJECTS order). Skip 0-5 ENG/KIS, 7 INT SCI. */
const NON_COMPOSITE = [
  { key: "math", idx: 6, las: ["Mathematics"] },
  { key: "agri", idx: 8, las: ["Agriculture and Nutrition", "Agriculture"] },
  { key: "sst", idx: 9, las: ["Social Studies"] },
  { key: "cre", idx: 10, las: ["Christian Religious Education Activities", "Religious Education", "CRE"] },
  { key: "ca", idx: 11, las: ["Creative Arts and Sports", "Creative Arts"] },
  { key: "pretech", idx: 12, las: ["Pre-Technical Studies"] }
];

const SKIP_LA = new Set([
  "English Grammar", "English Composition", "English Literature",
  "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
  "Integrated Science", "Integrated Science Paper 1", "Integrated Science Paper 2"
]);

const NAME_ALIASES = {
  "KEVIN GADO": "KEVINE OINDO",
  "KEVIN DINDO": "KEVINE OINDO",
  "KOFI AMAR": "KOFI ANAN",
  "KADRI ARAN": "KODI ANNAN",
  "AGNESS ANGILA": "AGNES ANGILA",
  "CHRISTIAN OMURINA": "CHRISTIAN OMUSINA"
};

function num(v) {
  return roundMarkToWhole(v);
}

function normalizeName(name) {
  return String(name || "").trim().toUpperCase().replace(/\s+/g, " ");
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
  }
  return marks.filter((n) => Number.isFinite(n) && n >= 0 && n <= 100);
}

function parseMarksUsingAdmission(admissionNumber, marksPart) {
  const clean = String(marksPart || "").replace(/\s+/g, "").toUpperCase();
  const adm = String(admissionNumber || "").trim().toUpperCase();
  if (adm && clean.includes(adm)) return parseMarksTail(clean.slice(clean.indexOf(adm) + adm.length));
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
  return { stream, name, marksPart: afterStream.slice(admMatch.index) };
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
  const { resolveBatchRow } = require("../src/utils/batchNumberFormat");
  const row = await resolveBatchRow(query, JOEL, BATCH_NUMBER);
  if (!row) throw new Error(`Batch not found: ${BATCH_NUMBER}`);
  return row;
}

(async () => {
  const dryRun = process.argv.includes("--dry-run");
  const overwrite = process.argv.includes("--overwrite");
  const pdfPath = process.argv.find((a) => a.startsWith("--pdf="))?.split("=").slice(1).join("=") || DEFAULT_PDF;
  if (!fs.existsSync(pdfPath)) throw new Error(`PDF not found: ${pdfPath}`);

  const batch = await resolveBatch();
  const batchId = Number(batch.id);
  const learners = await query(
    `SELECT id, full_name, admission_number, stream FROM learners
     WHERE institution_id=? AND status='Active' AND grade=?`,
    [JOEL, GRADE]
  );

  console.log(`[pdf-nc] Parsing ${pdfPath}`);
  const parsed = await pdf(fs.readFileSync(pdfPath));
  const rows = parsePdfRows(parsed.text);
  console.log(`[pdf-nc] ${rows.length} G9 rows (${dryRun ? "DRY-RUN" : "APPLY"}) non-composite only`);

  let written = 0;
  let skipped = 0;
  const unmatched = [];

  for (const row of rows) {
    const pool = learners.filter((l) => String(l.stream).toLowerCase() === String(row.stream).toLowerCase());
    const learner = matchParsedLearnerToDb({ full_name: row.name, stream: row.stream }, pool);
    if (!learner) {
      unmatched.push(`${row.stream} ${row.name}`);
      continue;
    }

    const marks = parseMarksUsingAdmission(learner.admission_number, row.marksPart || "");
    if (marks.length < 13) {
      skipped += 1;
      continue;
    }

    let reg = (await query(
      `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
      [JOEL, batchId, learner.id]
    ))[0];
    if (!reg && !dryRun) {
      const ins = await query(
        `INSERT INTO exam_candidate_registrations
         (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
         VALUES (?,?,?,?,?,?,?,?,1)`,
        [JOEL, batchId, learner.id, learner.full_name, learner.admission_number || "", GRADE, row.stream, "registered"]
      );
      reg = { id: ins.insertId };
    }

    for (const cfg of NON_COMPOSITE) {
      const val = num(marks[cfg.idx]);
      if (val == null) continue;
      for (const la of cfg.las) {
        if (SKIP_LA.has(la)) continue;
        if (!overwrite && !dryRun) {
          const ex = await query(
            `SELECT marks FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? LIMIT 1`,
            [JOEL, batchId, learner.id, la]
          );
          if (ex[0]?.marks != null && Number(ex[0].marks) >= 0) continue;
        }
        if (!dryRun) {
          await query(
            `INSERT INTO exam_marks_records
             (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, entered_by, status, metadata_json)
             VALUES (?,?,?,?,?,?,?, 'entered', ?)
             ON DUPLICATE KEY UPDATE marks=VALUES(marks), updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
            [
              JOEL, batchId, learner.id, reg?.id || null, la, val, USER_ID,
              JSON.stringify({ source: "import-g9-pdf-non-composite", key: cfg.key })
            ]
          );
        }
        written += 1;
      }
    }
  }

  console.log(`[pdf-nc] Marks written/updated: ${written}, skipped short rows: ${skipped}, unmatched: ${unmatched.length}`);
  if (unmatched.length) unmatched.slice(0, 15).forEach((u) => console.log(`  - ${u}`));

  if (!dryRun && written > 0) {
    const wf = require("../src/services/examWorkflowPipelineService");
    console.log("[pdf-nc] Rebuilding moderation + merit...");
    await wf.processModeration(query, JOEL, batchId, { incremental: false }, USER_ID);
    await wf.generateMeritList(query, JOEL, batchId, USER_ID);
  }
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
