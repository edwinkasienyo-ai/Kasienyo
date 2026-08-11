#!/usr/bin/env node
"use strict";
/**
 * Fill missing Grade 9 marks from Whole School PDF without deleting existing rows.
 * Usage:
 *   node scripts/import-g9-pdf-fill-missing.js --stream=Blue --areas=sst,cre
 *   node scripts/import-g9-pdf-fill-missing.js --dry-run
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pdf = require("pdf-parse");
const { query } = require("../src/config/db");
const { purgeImportSourceFiles } = require("./utils/purgeImportSourceFile");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const BATCH_NUMBER = "26-27-02-ET-SEL-001";
const GRADE = "Grade 9";
const DEFAULT_PDF = path.join(process.env.USERPROFILE || "", "Desktop", "WHOLE SCHOOL MARKS — GRADES 9 TO 1.pdf");

const AREA_MAP = {
  sst: { idx: 10, las: ["Social Studies"] },
  cre: { idx: 11, las: ["Christian Religious Education Activities", "Religious Education"] },
  agri: { idx: 12, las: ["Agriculture and Nutrition", "Agriculture"] },
  pretech: { idx: 13, las: ["Pre-Technical Studies"] },
  ca: { idx: 14, las: ["Creative Arts and Sports", "Creative Arts"] }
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
  "NICOLE JACKY ATIENO": "NICOLE ATIENO",
  "NICOLE JACKY": "NICOLE ATIENO",
  "RANNAM BRIGHTON": "BRANAM BRIGHTONE",
  "ERICK JUNIOR": "ERICK JUNIOR OBILO",
  "NAFTALI OTIENO": "NAFTALLY OTIENO"
};

function num(v) {
  if (v == null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return n;
}

function normalizeName(name) {
  return String(name || "").trim().toUpperCase().replace(/\s+/g, " ");
}

function expandMarkToken(token) {
  const digits = String(token || "").replace(/[^\d]/g, "");
  if (!digits) return [];
  if (digits.length === 4) {
    const a = Number(digits.slice(0, 2));
    const b = Number(digits.slice(2));
    if (a >= 0 && a <= 100 && b >= 0 && b <= 100) return [a, b];
  }
  const n = Number(digits);
  if (Number.isFinite(n) && n >= 0 && n <= 100) return [n];
  return [];
}

function parseMarksTail(tail) {
  const clean = String(tail || "").replace(/\s+/g, "");
  if (!clean) return [];
  return clean.split(".00").map((p) => p.replace(/[^\d]/g, "")).filter(Boolean).flatMap(expandMarkToken);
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

function hasMark(val) {
  if (val == null || val === "") return false;
  return Number.isFinite(Number(val));
}

(async () => {
  const dryRun = process.argv.includes("--dry-run");
  const streamFilter = process.argv.find((a) => a.startsWith("--stream="))?.split("=").slice(1).join("=") || "";
  const areasArg = process.argv.find((a) => a.startsWith("--areas="))?.split("=")[1] || "sst,cre";
  const areaKeys = areasArg.split(",").map((s) => s.trim().toLowerCase()).filter((k) => AREA_MAP[k]);
  if (!areaKeys.length) throw new Error(`No valid areas in: ${areasArg}`);

  const pdfPath = process.argv.find((a) => a.startsWith("--pdf="))?.split("=").slice(1).join("=") || DEFAULT_PDF;
  if (!fs.existsSync(pdfPath)) throw new Error(`PDF not found: ${pdfPath}`);

  const batch = (await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL, BATCH_NUMBER]
  ))[0];
  if (!batch) throw new Error(`Batch not found: ${BATCH_NUMBER}`);
  const batchId = Number(batch.id);

  const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
  const learners = await query(
    `SELECT id, full_name, admission_number, stream FROM learners
     WHERE institution_id=? AND status='Active' AND grade=? AND admission_number NOT LIKE 'JOC/G9/%'`,
    [JOEL, GRADE]
  );

  console.log(`[pdf-fill] Parsing ${pdfPath}`);
  const parsed = await pdf(fs.readFileSync(pdfPath));
  let rows = parsePdfRows(parsed.text);
  if (streamFilter) rows = rows.filter((r) => String(r.stream).toLowerCase() === streamFilter.toLowerCase());
  console.log(`[pdf-fill] ${rows.length} PDF rows (${streamFilter || "all streams"}) areas=${areaKeys.join(",")} (${dryRun ? "DRY-RUN" : "APPLY"})`);

  let filled = 0;
  let skippedHas = 0;
  let skippedNoMatch = 0;

  for (const row of rows) {
    const pool = learners.filter((l) => String(l.stream).toLowerCase() === String(row.stream).toLowerCase());
    const learner = matchParsedLearnerToDb({ full_name: row.name, stream: row.stream }, pool);
    if (!learner) {
      skippedNoMatch += 1;
      continue;
    }

    const marks = parseMarksUsingAdmission(learner.admission_number, row.marksPart || "");
    if (!marks.length) continue;

    const existing = await query(
      `SELECT learning_area, marks FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [JOEL, batchId, learner.id]
    );
    const byLa = {};
    existing.forEach((m) => { byLa[m.learning_area] = m.marks; });

    for (const areaKey of areaKeys) {
      const cfg = AREA_MAP[areaKey];
      const val = cfg.idx < marks.length ? num(marks[cfg.idx]) : null;
      if (val == null) continue;
      const already = cfg.las.some((la) => hasMark(byLa[la]));
      if (already) {
        skippedHas += 1;
        continue;
      }

      console.log(`  FILL ${row.stream} ${learner.full_name}: ${cfg.las[0]} = ${val}`);
      if (!dryRun) {
        let reg = (await query(
          `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
          [JOEL, batchId, learner.id]
        ))[0];
        if (!reg) {
          const ins = await query(
            `INSERT INTO exam_candidate_registrations
             (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
             VALUES (?,?,?,?,?,?,?,?,1)`,
            [JOEL, batchId, learner.id, learner.full_name, learner.admission_number || "", GRADE, row.stream, "registered"]
          );
          reg = { id: ins.insertId };
        }
        for (const la of cfg.las) {
          await query(
            `INSERT INTO exam_marks_records
             (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, entered_by, status, metadata_json)
             VALUES (?,?,?,?,?,?,?, 'entered', ?)
             ON DUPLICATE KEY UPDATE marks=VALUES(marks), updated_at=NOW()`,
            [
              JOEL, batchId, learner.id, reg.id, la, val, USER_ID,
              JSON.stringify({ source: "import-g9-pdf-fill-missing", area: areaKey })
            ]
          );
          byLa[la] = val;
        }
      }
      filled += 1;
    }
  }

  console.log(`\n[pdf-fill] Filled ${filled}, skipped (already had mark) ${skippedHas}, unmatched ${skippedNoMatch}`);
  if (!dryRun && filled > 0) {
    purgeImportSourceFiles({ files: [pdfPath], dryRun: false });
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
