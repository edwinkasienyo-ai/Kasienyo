#!/usr/bin/env node
"use strict";

/**
 * Compare Joel Omino DB marks against authority PDF parse cache.
 * Usage: node scripts/verify-joel-authority-marks.js
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const INSTITUTION_ID = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const DATA_DIR = path.join(__dirname, "data", "joel-omino-parsed");

const BATCHES = {
  headstart: { id: 32, file: "headstart-g9-term2-2026-authority.json", grade: 9 },
  end_term: { id: 57, file: "end-term-2026-term1-authority.json" },
  mid_term: { id: 84, file: "midterm-2026-term2-authority.json" }
};

function loadJson(name) {
  const p = path.join(DATA_DIR, name);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

async function dbMarksForBatch(batchId) {
  const rows = await query(
    `SELECT l.full_name, l.grade, l.stream, emr.learning_area, emr.marks, emr.special_code
     FROM exam_marks_records emr
     JOIN learners l ON l.id = emr.learner_id
     WHERE emr.institution_id = ? AND emr.batch_id = ?
     ORDER BY l.grade, l.stream, l.full_name, emr.learning_area`,
    [INSTITUTION_ID, batchId]
  );
  const map = new Map();
  rows.forEach((r) => {
    const key = `${r.grade}::${r.stream}::${normalizeName(r.full_name)}`;
    if (!map.has(key)) map.set(key, { grade: r.grade, stream: r.stream, name: r.full_name, marks: {} });
    const val = r.special_code || Number(r.marks);
    map.get(key).marks[r.learning_area] = val;
  });
  return map;
}

function learnersFromParsed(parsed, singleGrade = null) {
  const out = [];
  for (const [gk, payload] of Object.entries(parsed.grades || {})) {
    const gN = Number(gk);
    if (singleGrade != null && gN !== singleGrade) continue;
    (payload.learners || []).forEach((l) => out.push({ ...l, grade_num: gN, grade: l.grade || `Grade ${gN}` }));
  }
  return out;
}

function compareMaps(label, parsedLearners, dbMap) {
  let matched = 0;
  let missingInDb = 0;
  let markMismatch = 0;
  const missing = [];
  const mismatches = [];

  parsedLearners.forEach((p) => {
    const key = `${p.grade}::${p.stream}::${normalizeName(p.full_name)}`;
    const db = dbMap.get(key);
    if (!db) {
      missingInDb += 1;
      if (missing.length < 10) missing.push({ name: p.full_name, stream: p.stream, grade: p.grade });
      return;
    }
    matched += 1;
    for (const [la, val] of Object.entries(p.subject_marks || {})) {
      const dbVal = db.marks[la];
      if (dbVal == null && val == null) continue;
      if (Number(dbVal) !== Number(val) && String(dbVal || "") !== String(val || "")) {
        markMismatch += 1;
        if (mismatches.length < 5) {
          mismatches.push({ name: p.full_name, la, pdf: val, db: dbVal });
        }
      }
    }
  });

  return {
    label,
    pdf_learners: parsedLearners.length,
    db_learners: dbMap.size,
    matched,
    missing_in_db: missingInDb,
    mark_mismatches: markMismatch,
    sample_missing: missing,
    sample_mismatches: mismatches
  };
}

async function main() {
  const report = {};

  const hsParsed = loadJson(BATCHES.headstart.file);
  if (hsParsed) {
    const db = await dbMarksForBatch(BATCHES.headstart.id);
    report.headstart_g9 = compareMaps(
      "Head Start G9",
      learnersFromParsed(hsParsed, 9),
      db
    );
  }

  const etParsed = loadJson(BATCHES.end_term.file);
  if (etParsed) {
    const db = await dbMarksForBatch(BATCHES.end_term.id);
    report.end_term_all = compareMaps("End Term 1", learnersFromParsed(etParsed), db);
    for (let g = 1; g <= 9; g += 1) {
      report[`end_term_g${g}`] = compareMaps(
        `End Term G${g}`,
        learnersFromParsed(etParsed, g),
        db
      );
    }
  }

  const mtParsed = loadJson(BATCHES.mid_term.file);
  if (mtParsed) {
    const db = await dbMarksForBatch(BATCHES.mid_term.id);
    report.mid_term_all = compareMaps("Mid Term 2", learnersFromParsed(mtParsed), db);
    for (const g of [1, 2, 3, 4, 5, 7, 8, 9]) {
      report[`mid_term_g${g}`] = compareMaps(
        `Mid Term G${g}`,
        learnersFromParsed(mtParsed, g),
        db
      );
    }
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
