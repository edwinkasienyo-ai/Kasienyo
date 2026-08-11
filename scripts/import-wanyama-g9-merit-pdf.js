#!/usr/bin/env node
"use strict";
/**
 * Import Wanyama Grade 9 marks from provisional merit PDF export (24 Jul 2026).
 * Usage:
 *   node scripts/import-wanyama-g9-merit-pdf.js [--dry-run]
 *   node scripts/import-wanyama-g9-merit-pdf.js --rebuild-moderation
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
const DATA_PATH = path.join(__dirname, "data", "wanyama-g9-merit-2026-07-24.json");
const dryRun = process.argv.includes("--dry-run");
const rebuildMod = process.argv.includes("--rebuild-moderation");

const NAME_ALIASES = {
  "ROSELYNE ADHI…": "ROSELYNE ADHIAMBO",
  "FABRIGAS OKINYI": "FABRIGAS OKINYI",
  "NICOL BRITTNEY": "NICOLE BRITTNEY"
};

function normName(v) {
  return String(v || "").trim().toUpperCase().replace(/\s+/g, " ");
}

async function resolveBatch(batchNumber) {
  const rows = await query(
    `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [WANYAMA, batchNumber]
  );
  if (!rows[0]) throw new Error(`Batch not found for Wanyama: ${batchNumber}`);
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
    [
      WANYAMA, batchId, learner.id, learner.full_name, learner.admission_number || "",
      grade, learner.stream || "All", "registered", 1
    ]
  );
  return Number(res.insertId);
}

async function upsertMark(batchId, learnerId, regId, la, value) {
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
      JSON.stringify({
        source: "wanyama-g9-merit-pdf-2026-07-24",
        imported_at: new Date().toISOString()
      })
    ]
  );
  return true;
}

(async () => {
  const spec = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  const batch = await resolveBatch(spec.batch_number);
  const batchId = Number(batch.id);
  const grade = spec.grade || "Grade 9";
  const subjects = spec.subjects || [];

  if (!dryRun) {
    await query(
      `DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
      [WANYAMA, batchId]
    );
  }
  const learners = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=? AND status='Active' AND grade=?`,
    [WANYAMA, grade]
  );

  let written = 0;
  let matched = 0;
  const unmatched = [];

  for (const row of spec.learners || []) {
    const name = NAME_ALIASES[row.name] || row.name;
    const learner = matchParsedLearnerToDb({ full_name: name, stream: "All" }, learners)
      || matchParsedLearnerToDb({ full_name: name }, learners);
    if (!learner) {
      unmatched.push(name);
      continue;
    }
    matched += 1;
    if (dryRun) continue;

    const regId = await ensureRegistration(batchId, learner, grade);
    const marks = Array.isArray(row.marks) ? row.marks : [];
    for (let i = 0; i < subjects.length; i += 1) {
      const la = subjects[i];
      const val = marks[i];
      if (val == null || val === "") continue;
      if (await upsertMark(batchId, learner.id, regId, la, val)) written += 1;
    }
  }

  let moderation = null;
  let merit = null;
  if (!dryRun && rebuildMod) {
    moderation = await wf.processModeration(query, WANYAMA, batchId, { incremental: false }, USER_ID);
    merit = await wf.generateMeritList(query, WANYAMA, batchId, USER_ID);
  }

  const markCount = await query(
    `SELECT COUNT(*) n FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [WANYAMA, batchId]
  );

  process.stdout.write(JSON.stringify({
    institution_id: WANYAMA,
    batch_id: batchId,
    batch_number: spec.batch_number,
    dry_run: dryRun,
    learners_in_pdf: (spec.learners || []).length,
    learners_matched: matched,
    marks_written: dryRun ? 0 : written,
    marks_in_db: Number(markCount[0]?.n || 0),
    unmatched,
    moderation: moderation ? { status: moderation.status || "ok" } : null,
    merit: merit ? { generated: true } : null
  }, null, 2));
  process.exit(unmatched.length ? 0 : 0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
