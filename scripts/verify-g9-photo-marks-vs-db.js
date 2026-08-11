#!/usr/bin/env node
"use strict";
/**
 * Compare Grade 9 photo marks (wave9-images JSON) vs DB batch #56.
 * Photo PDF is image-only; JSON transcriptions are the source of truth.
 * Usage: node scripts/verify-g9-photo-marks-vs-db.js [--fix]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const FIX = process.argv.includes("--fix");
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

const SUBJECT_LA = {
  mathematics: "Mathematics",
  maths: "Mathematics",
  cre: "Christian Religious Education Activities",
  "social_studies": "Social Studies",
  sst: "Social Studies",
  pretech: "Pre-Technical Studies",
  pre_technical: "Pre-Technical Studies",
  agriculture: "Agriculture and Nutrition",
  english: "English Grammar"
};

const WAVE_FILES = [
  "joel-handwritten-marks-batch83-wave9.json",
  "joel-handwritten-marks-batch83-wave11.json",
  "joel-handwritten-marks-batch83-wave9-images.json"
];

function loadPhotoSections() {
  /** stream|subject|name → { section, row } — later files override (photos last). */
  const map = new Map();
  for (const f of WAVE_FILES) {
    const p = path.join(__dirname, "data", f);
    if (!fs.existsSync(p)) continue;
    const data = JSON.parse(fs.readFileSync(p, "utf8"));
    (data.sections || []).filter((s) => s.grade === "Grade 9").forEach((sec) => {
      for (const row of sec.learners || []) {
        const key = `${sec.stream}|${String(sec.subject || "").toLowerCase()}|${normalizeName(row.name)}`;
        map.set(key, { sec, row });
      }
    });
  }
  const bySec = new Map();
  for (const { sec, row } of map.values()) {
    const sk = `${sec.stream}|${sec.subject}`;
    if (!bySec.has(sk)) bySec.set(sk, { ...sec, learners: [] });
    bySec.get(sk).learners.push(row);
  }
  return [...bySec.values()];
}

(async () => {
  const sections = loadPhotoSections();
  const learners = await query(
    `SELECT id, full_name, grade, stream, admission_number FROM learners
     WHERE institution_id=? AND status='Active' AND grade='Grade 9'`,
    [JOEL]
  );

  const mismatches = [];
  const matched = [];
  const missingDb = [];
  const missingPhoto = [];

  for (const sec of sections) {
    const la = SUBJECT_LA[String(sec.subject || "").toLowerCase().replace(/\s+/g, "_")];
    if (!la) continue;
    const pool = learners.filter((l) => String(l.stream).toLowerCase() === String(sec.stream).toLowerCase());

    for (const row of sec.learners || []) {
      if (row.mark == null || row.mark === "") continue;
      const expected = Number(row.mark);
      const learner = matchParsedLearnerToDb({ full_name: row.name, stream: sec.stream }, pool);
      if (!learner) {
        missingDb.push({ stream: sec.stream, subject: sec.subject, name: row.name, expected });
        continue;
      }
      const dbRows = await query(
        `SELECT marks FROM exam_marks_records
         WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area IN (?,?)
         LIMIT 1`,
        [JOEL, BATCH, learner.id, la, la === "Christian Religious Education Activities" ? "Religious Education" : la]
      );
      const actual = dbRows[0]?.marks != null ? Number(dbRows[0].marks) : null;
      if (actual == null) {
        missingPhoto.push({ stream: sec.stream, subject: sec.subject, name: learner.full_name, expected });
        if (FIX) {
          const reg = await query(
            `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
            [JOEL, BATCH, learner.id]
          );
          let regId = reg[0]?.id;
          if (!regId) {
            const ins = await query(
              `INSERT INTO exam_candidate_registrations
               (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
               VALUES (?,?,?,?,?,?,?,?,1)`,
              [JOEL, BATCH, learner.id, learner.full_name, learner.admission_number || "", "Grade 9", sec.stream, "registered"]
            );
            regId = ins.insertId;
          }
          await query(
            `INSERT INTO exam_marks_records
             (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, entered_by, status, metadata_json)
             VALUES (?,?,?,?,?,?,?,'entered',?)
             ON DUPLICATE KEY UPDATE marks=VALUES(marks), updated_at=NOW()`,
            [JOEL, BATCH, learner.id, regId, la, expected, USER_ID,
              JSON.stringify({ source: "verify-g9-photo-fix", fixed_at: new Date().toISOString() })]
          );
        }
      } else if (Math.abs(actual - expected) > 0.01) {
        mismatches.push({
          stream: sec.stream, subject: sec.subject, name: learner.full_name,
          expected, actual, learner_id: learner.id, la
        });
        if (FIX) {
          await query(
            `UPDATE exam_marks_records SET marks=?, updated_at=NOW(),
             metadata_json=JSON_SET(COALESCE(metadata_json,'{}'), '$.source', 'verify-g9-photo-fix')
             WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?`,
            [expected, JOEL, BATCH, learner.id, la]
          );
        }
      } else {
        matched.push({ stream: sec.stream, subject: sec.subject, name: learner.full_name, mark: expected });
      }
    }
  }

  const report = {
    batch_id: BATCH,
    photo_sections: sections.length,
    matched: matched.length,
    mismatches: mismatches.length,
    missing_in_db: missingDb.length,
    missing_marks_in_db: missingPhoto.length,
    fixed: FIX,
    mismatch_details: mismatches.slice(0, 50),
    missing_db_details: missingDb.slice(0, 30),
    missing_marks_details: missingPhoto.slice(0, 30)
  };

  const outPath = path.join(__dirname, "data", "g9-photo-marks-verify-report.json");
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

  console.log(`[verify] Photo sections: ${sections.length}`);
  console.log(`[verify] Matched: ${matched.length}, Mismatches: ${mismatches.length}, Not in DB: ${missingDb.length}, Missing marks: ${missingPhoto.length}`);
  if (mismatches.length) {
    console.log("\nMismatches (first 20):");
    mismatches.slice(0, 20).forEach((m) =>
      console.log(`  ${m.stream} ${m.name} ${m.subject}: photo=${m.expected} db=${m.actual}`)
    );
  }
  if (missingDb.length) {
    console.log("\nNot in register (first 10):");
    missingDb.slice(0, 10).forEach((m) => console.log(`  ${m.stream} ${m.name} ${m.subject}=${m.expected}`));
  }
  console.log(`\n[verify] Report: ${outPath}`);
  process.exit(mismatches.length && !FIX ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
