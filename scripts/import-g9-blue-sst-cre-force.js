#!/usr/bin/env node
"use strict";
/** Force-fill Blue SST/CRE from PDF for learners missing those areas (by name list). */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pdf = require("pdf-parse");
const { query } = require("../src/config/db");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const { purgeImportSourceFiles } = require("./utils/purgeImportSourceFile");

const JOEL = 3;
const BATCH = 56;
const USER = 1;
const PDF = process.argv.find((a) => a.startsWith("--pdf="))?.split("=").slice(1).join("=") || "/tmp/whole-school-g9.pdf";

const NAME_ALIASES = {
  "BABRA ATIENO": "ABRA ATIENO",
  "CLIDE AMONY": "CLYDE ANTONY",
  "FIDELLIS OMULLO": "FIDELIS OMULO",
  "NICOLE JACKY": "NICOLE ATIENO",
  "RANNAM BRIGHTON": "BRANAM BRIGHTONE",
  "PALEK MOU": "PALEK MOU ATEM",
  "ERICK JUNIOR": "ERICK JUNIOR OBILO",
  "NAFTALI OTIENO": "NAFTALLY OTIENO",
  "LEON HENRY OMONDI": "LEON HENRY"
};

function normalizeName(n) {
  return String(n || "").trim().toUpperCase().replace(/\s+/g, " ");
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

function expandMarkToken(token) {
  const digits = String(token || "").replace(/[^\d]/g, "");
  if (digits.length === 4) {
    const a = Number(digits.slice(0, 2));
    const b = Number(digits.slice(2));
    if (a <= 100 && b <= 100) return [a, b];
  }
  const n = Number(digits);
  return Number.isFinite(n) && n <= 100 ? [n] : [];
}

function parseMarksUsingAdmission(adm, part) {
  const clean = String(part || "").replace(/\s+/g, "").toUpperCase();
  const a = String(adm || "").toUpperCase();
  if (a && clean.includes(a)) {
    return clean.slice(clean.indexOf(a) + a.length).split(".00")
      .map((p) => p.replace(/[^\d]/g, "")).filter(Boolean).flatMap(expandMarkToken);
  }
  const lin = clean.match(/LIN-\d+/);
  if (!lin) return [];
  return clean.slice(lin.index + lin[0].length).split(".00")
    .map((p) => p.replace(/[^\d]/g, "")).filter(Boolean).flatMap(expandMarkToken);
}

function extractRow(seg) {
  const m = seg.match(/Grade\s+9\s+Blue\s*/i);
  if (!m) return null;
  const after = seg.slice(m.index + m[0].length);
  const adm = after.match(/(LIN-\d+|JOC\/G9\/B\/\d+)/i);
  if (!adm) return null;
  const name = after.slice(0, adm.index).trim().replace(/\s+/g, " ");
  return { name: NAME_ALIASES[normalizeName(name)] || name, marksPart: after.slice(adm.index) };
}

(async () => {
  const dryRun = process.argv.includes("--dry-run");
  const buf = fs.readFileSync(PDF);
  const text = (await pdf(buf)).text.replace(/\s+/g, " ");
  const rows = text.split(/(?=(?:\d+\s+)?Grade\s+9\s+Blue\s*)/i).map(extractRow).filter(Boolean);
  const byName = new Map();
  rows.forEach((r) => {
    byName.set(normalizeName(r.name), r);
    const alias = NAME_ALIASES[normalizeName(r.name)];
    if (alias) byName.set(normalizeName(alias), r);
  });

  const CANONICAL_ALIASES = {
    "ERICK JUNIOR": "ERICK JUNIOR OBILO",
    "NICOLE JACKY": "NICOLE ATIENO",
    "PALEK MOU": "PALEK MOU ATEM",
    "RANNAM BRIGHTON": "BRANAM BRIGHTONE",
    "HARUM RAMSEY": "HARUN RAMSEY",
    "PHRAZIA AKINYI": "PHRASIA AKINYI"
  };

  const learners = await query(
    `SELECT id, full_name, admission_number FROM learners
     WHERE institution_id=? AND grade='Grade 9' AND stream='Blue' AND status='Active'
       AND admission_number NOT LIKE 'JOC/G9/%'`,
    [JOEL]
  );

  let filled = 0;
  for (const l of learners) {
    const missingSst = !(await query(
      `SELECT 1 FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area='Social Studies' AND marks IS NOT NULL LIMIT 1`,
      [JOEL, BATCH, l.id]
    ))[0];
    const missingCre = !(await query(
      `SELECT 1 FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area IN ('Christian Religious Education Activities','Religious Education') AND marks IS NOT NULL LIMIT 1`,
      [JOEL, BATCH, l.id]
    ))[0];
    if (!missingSst && !missingCre) continue;

    const row = byName.get(normalizeName(l.full_name))
      || byName.get(normalizeName(CANONICAL_ALIASES[normalizeName(l.full_name)] || ""));
    if (!row) {
      console.log(`  NO PDF ROW: ${l.full_name}`);
      continue;
    }
    const marks = parseMarksUsingAdmission(l.admission_number, row.marksPart);
    if (!marks.length) {
      console.log(`  NO MARKS PARSED: ${l.full_name}`);
      continue;
    }
    const sst = num(marks[10]);
    const cre = num(marks[11]);
    if (missingSst && sst != null) {
      console.log(`  SST ${l.full_name}: ${sst}`);
      if (!dryRun) {
        const reg = (await query(`SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`, [JOEL, BATCH, l.id]))[0];
        const regId = reg?.id || (await query(`INSERT INTO exam_candidate_registrations (institution_id,batch_id,learner_id,learner_name,admission_number,grade,stream,status,session_id) VALUES (?,?,?,?,?,?,?,?,1)`, [JOEL, BATCH, l.id, l.full_name, l.admission_number, "Grade 9", "Blue", "registered"])).insertId;
        await query(
          `INSERT INTO exam_marks_records (institution_id,batch_id,learner_id,candidate_registration_id,learning_area,marks,entered_by,status) VALUES (?,?,?,?,?,?,1,'entered') ON DUPLICATE KEY UPDATE marks=VALUES(marks)`,
          [JOEL, BATCH, l.id, regId, "Social Studies", sst]
        );
      }
      filled += 1;
    }
    if (missingCre && cre != null) {
      console.log(`  CRE ${l.full_name}: ${cre}`);
      if (!dryRun) {
        const reg = (await query(`SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`, [JOEL, BATCH, l.id]))[0];
        const regId = reg?.id || (await query(`INSERT INTO exam_candidate_registrations (institution_id,batch_id,learner_id,learner_name,admission_number,grade,stream,status,session_id) VALUES (?,?,?,?,?,?,?,?,1)`, [JOEL, BATCH, l.id, l.full_name, l.admission_number, "Grade 9", "Blue", "registered"])).insertId;
        for (const la of ["Christian Religious Education Activities", "Religious Education"]) {
          await query(
            `INSERT INTO exam_marks_records (institution_id,batch_id,learner_id,candidate_registration_id,learning_area,marks,entered_by,status) VALUES (?,?,?,?,?,?,1,'entered') ON DUPLICATE KEY UPDATE marks=VALUES(marks)`,
            [JOEL, BATCH, l.id, regId, la, cre]
          );
        }
      }
      filled += 1;
    }
  }
  console.log(`\nFilled ${filled} (${dryRun ? "dry-run" : "applied"})`);
  if (!dryRun && filled > 0) {
    purgeImportSourceFiles({ files: [PDF], dryRun: false });
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
