#!/usr/bin/env node
"use strict";
/**
 * Import Wanyama Grade 7/8/9 marks from JSON archives.
 * Usage:
 *   node scripts/import-wanyama-grade-merit.js --grade=7
 *   node scripts/import-wanyama-grade-merit.js --grade=8
 *   node scripts/import-wanyama-grade-merit.js --grade=9
 *   node scripts/import-wanyama-grade-merit.js --all --rebuild-moderation
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const wf = require("../src/services/examWorkflowPipelineService");

const WANYAMA = Number(process.env.WANYAMA_INSTITUTION_ID || 4);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const dryRun = process.argv.includes("--dry-run");
const rebuildMod = process.argv.includes("--rebuild-moderation");
const importAll = process.argv.includes("--all");

const GRADE_FILES = {
  7: "wanyama-g7-merit-2026-07.json",
  8: "wanyama-g8-merit-2026-07.json",
  9: "wanyama-g9-merit-2026-07-24.json"
};

const NAME_ALIASES = {
  "ROSELYNE ADHI…": "ROSELYNE ADHIAMBO",
  "NICOL BRITTNEY": "NICOLE BRITTNEY",
  "JUNIOUR WASHINGTON": "JUNIOR WASHINGTON",
  "SAMWEL ODHIAMBO": "SAMWEL ODHIAMBO",
  "SALIVER ODHIAMBO": "SILVER ODHIAMBO",
  "BRARIL MILTON": "BRAIL MILTON",
  "MICHEAL ONYANGO": "MICHEAEL ONYANGO",
  "MARION GORRETY.": "MARION GORRETY",
  "WASHINGTON OD…": "WASHINGTON ODONGO"
};

function resolveGradeLearner(rawName, learners, gradeNum) {
  const target = String(rawName || "").trim().toUpperCase();
  const exact = learners.find((l) => String(l.full_name || "").trim().toUpperCase() === target);
  if (exact) return exact;
  if (gradeNum === 7) {
    if (target === "SHARON") {
      return learners.find((l) => /^SHARON\b/i.test(String(l.full_name || ""))) || null;
    }
    if (target === "MARION GORRETY") {
      return learners.find((l) => /MARION\s+GORRETY/i.test(String(l.full_name || ""))) || null;
    }
  }
  return matchParsedLearnerToDb({ full_name: rawName, stream: "All" }, learners)
    || matchParsedLearnerToDb({ full_name: rawName }, learners);
}

function resolveGradeArg() {
  const hit = process.argv.find((a) => /^--grade=/.test(a));
  if (!hit) return importAll ? null : 9;
  return Number(hit.split("=")[1]);
}

async function resolveBatch(batchNumber) {
  const rows = await query(
    `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [WANYAMA, batchNumber]
  );
  if (!rows[0]) throw new Error(`Batch not found: ${batchNumber}`);
  return rows[0];
}

async function ensureRegistration(batchId, learner, grade) {
  const existing = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [WANYAMA, batchId, learner.id]
  );
  if (existing[0]?.id) return Number(existing[0].id);
  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [WANYAMA, batchId, learner.id, learner.full_name, learner.admission_number || "",
      grade, learner.stream || "All", "registered", 1]
  );
  return Number(res.insertId);
}

async function upsertMark(batchId, learnerId, regId, la, value) {
  if (value == null || value === "") return false;
  const isX = String(value).toUpperCase() === "X";
  const marks = isX ? null : Number(value);
  if (!isX && (!Number.isFinite(marks) || marks < 0 || marks > 100)) return false;
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code), entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [
      WANYAMA, batchId, learnerId, regId, la,
      isX ? null : marks,
      isX ? "X" : null,
      USER_ID,
      "entered",
      JSON.stringify({ source: "wanyama-grade-merit-import", imported_at: new Date().toISOString() })
    ]
  );
  return true;
}

async function importGrade(gradeNum) {
  const file = GRADE_FILES[gradeNum];
  if (!file) throw new Error(`No data file for grade ${gradeNum}`);
  const spec = JSON.parse(fs.readFileSync(path.join(__dirname, "data", file), "utf8"));
  const batch = await resolveBatch(spec.batch_number);
  const batchId = Number(batch.id);
  const grade = spec.grade || `Grade ${gradeNum}`;
  const subjects = spec.subjects || [];

  const learners = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=? AND COALESCE(status,'active')='active' AND grade=?`,
    [WANYAMA, grade]
  );

  let written = 0;
  let matched = 0;
  const unmatched = [];

  for (const row of spec.learners || []) {
    const rawName = NAME_ALIASES[row.name] || row.name;
    const learner = resolveGradeLearner(rawName, learners, gradeNum);
    if (!learner) {
      unmatched.push(rawName);
      continue;
    }
    matched += 1;
    if (dryRun) continue;

    const regId = await ensureRegistration(batchId, learner, grade);
    const marks = Array.isArray(row.marks) ? row.marks : [];
    for (let i = 0; i < subjects.length; i += 1) {
      const la = subjects[i];
      const val = marks[i];
      if (await upsertMark(batchId, learner.id, regId, la, val)) written += 1;
    }
  }

  return { grade, batch_id: batchId, matched, written, unmatched, learners_in_file: (spec.learners || []).length };
}

(async () => {
  const gradeArg = resolveGradeArg();
  const grades = gradeArg ? [gradeArg] : [7, 8, 9];
  const results = [];

  for (const g of grades) {
    results.push(await importGrade(g));
  }

  let moderation = null;
  let merit = null;
  const batchId = results[0]?.batch_id;
  if (!dryRun && rebuildMod && batchId) {
    moderation = await wf.processModeration(query, WANYAMA, batchId, { incremental: false }, USER_ID);
    merit = await wf.generateMeritList(query, WANYAMA, batchId, USER_ID);
  }

  const markCount = batchId ? await query(
    `SELECT COUNT(*) n FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [WANYAMA, batchId]
  ) : [{ n: 0 }];

  process.stdout.write(JSON.stringify({
    institution_id: WANYAMA,
    batch_id: batchId,
    dry_run: dryRun,
    grades: results,
    marks_in_db: Number(markCount[0]?.n || 0),
    moderation: moderation ? { status: moderation.status, learners: moderation.marks_json?.learners?.length || 0 } : null,
    merit_generated: Boolean(merit)
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
