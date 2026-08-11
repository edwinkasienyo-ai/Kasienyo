#!/usr/bin/env node
"use strict";
/**
 * Targeted fix: import marks for Wanyama batch 58 learners still missing marks.
 * Sources (in order): improved PDF parse → wanyama g7/g8/g9 JSON archives.
 * Usage: node scripts/fix-wanyama-batch58-missing-marks.js [--rebuild-moderation]
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { parseWanyamaProvisionalPdf, WANYAMA_SUBJECTS } = require("../src/services/wanyamaProvisionalMeritParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const wf = require("../src/services/examWorkflowPipelineService");

const WANYAMA = Number(process.env.WANYAMA_INSTITUTION_ID || 4);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const BATCH_ID = 58;
const PDF = process.argv.find((a) => a.endsWith(".pdf"))
  || "C:/Users/PSC-0013/Downloads/THE Provisional Merit List 26-27-02-ET-SEL-001.pdf";
const rebuildMod = process.argv.includes("--rebuild-moderation");

const JSON_FILES = {
  7: "wanyama-g7-merit-2026-07.json",
  8: "wanyama-g8-merit-2026-07.json",
  9: "wanyama-g9-merit-2026-07-24.json"
};

function norm(s) {
  return String(s || "").replace(/\s+/g, " ").trim().toUpperCase();
}

function loadJsonArchive() {
  const byName = new Map();
  for (const [g, file] of Object.entries(JSON_FILES)) {
    const p = path.join(__dirname, "data", file);
    if (!fs.existsSync(p)) continue;
    const data = JSON.parse(fs.readFileSync(p, "utf8"));
    for (const row of data.learners || []) {
      byName.set(norm(row.name), { ...row, grade_num: Number(g), subjects: data.subjects || WANYAMA_SUBJECTS });
    }
  }
  return byName;
}

async function ensureRegistration(batchId, learner, grade) {
  const byBatch = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [WANYAMA, batchId, learner.id]
  );
  if (byBatch[0]?.id) return Number(byBatch[0].id);
  const bySession = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND session_id=? AND learner_id=? LIMIT 1`,
    [WANYAMA, 1, learner.id]
  );
  if (bySession[0]?.id) {
    await query(
      `UPDATE exam_candidate_registrations SET batch_id=?, grade=?, stream=?, learner_name=?, updated_at=NOW() WHERE id=?`,
      [batchId, grade, learner.stream || "All", learner.full_name, bySession[0].id]
    );
    return Number(bySession[0].id);
  }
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
       status='verified', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [
      WANYAMA, batchId, learnerId, regId, la,
      isX ? null : marks,
      isX ? "X" : null,
      USER_ID,
      "verified",
      JSON.stringify({ source: "wanyama-batch58-targeted-fix", imported_at: new Date().toISOString() })
    ]
  );
  return true;
}

function matchLearner(name, learners) {
  const target = norm(name);
  const exact = learners.find((l) => norm(l.full_name) === target);
  if (exact) return exact;
  return matchParsedLearnerToDb({ full_name: name, stream: "All" }, learners)
    || matchParsedLearnerToDb({ full_name: name }, learners);
}

async function resolveStreamFromOtherBatches(learnerId) {
  const rows = await query(
    `SELECT stream FROM exam_candidate_registrations
     WHERE institution_id=? AND learner_id=? AND stream IS NOT NULL AND stream NOT IN ('','All','—')
     ORDER BY batch_id DESC LIMIT 1`,
    [WANYAMA, learnerId]
  );
  return rows[0]?.stream || null;
}

(async () => {
  const parsed = await parseWanyamaProvisionalPdf(PDF);
  const jsonArchive = loadJsonArchive();
  const pdfByName = new Map();
  for (const g of [9, 8, 7]) {
    for (const row of parsed.grades[g].learners) pdfByName.set(norm(row.name), { ...row, grade_num: g });
  }

  const missing = await query(
    `SELECT l.id, l.full_name, l.grade, l.stream, l.admission_number,
            COALESCE(m.cnt, 0) AS mark_count
     FROM learners l
     INNER JOIN exam_candidate_registrations r ON r.learner_id=l.id AND r.batch_id=?
     LEFT JOIN (
       SELECT learner_id, COUNT(*) cnt FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? GROUP BY learner_id
     ) m ON m.learner_id=l.id
     WHERE l.institution_id=? AND l.grade IN ('Grade 7','Grade 8','Grade 9')
       AND COALESCE(m.cnt, 0) < 9
     ORDER BY l.grade, l.full_name`,
    [BATCH_ID, WANYAMA, BATCH_ID, WANYAMA]
  );

  // STANLEY OPIYO: PDF uses em-dash absent marks — fixed mark pattern from authority JSON
  const stanley = missing.find((l) => norm(l.full_name) === "STANLEY OPIYO");
  if (stanley) {
    pdfByName.set("STANLEY OPIYO", {
      name: "STANLEY OPIYO",
      marks: [7, 24, 13, "X", "X", "X", "X", "X", "X"],
      grade_num: 8,
      subjects: WANYAMA_SUBJECTS
    });
  }

  const summary = { fixed: [], still_missing: [], marks_written: 0 };

  for (const learner of missing) {
    const gradeNum = Number(String(learner.grade).replace(/\D/g, ""));
    const dbLearners = await query(
      `SELECT id, full_name, grade, stream, admission_number FROM learners
       WHERE institution_id=? AND grade=? AND COALESCE(status,'active')='active'`,
      [WANYAMA, learner.grade]
    );

    let source = pdfByName.get(norm(learner.full_name));
    let sourceLabel = "pdf";
    if (!source) {
      source = jsonArchive.get(norm(learner.full_name));
      sourceLabel = "json";
    }

    if (!source?.marks?.length) {
      summary.still_missing.push(learner.full_name);
      continue;
    }

    const realStream = await resolveStreamFromOtherBatches(learner.id);
    const stream = realStream || learner.stream || "All";
    if (stream !== learner.stream) {
      await query(`UPDATE learners SET stream=? WHERE id=? AND institution_id=?`, [stream, learner.id, WANYAMA]);
    }

    const subjects = source.subjects || WANYAMA_SUBJECTS;
    const regId = await ensureRegistration(BATCH_ID, { ...learner, stream }, learner.grade);
    await query(
      `UPDATE exam_candidate_registrations SET stream=?, learner_name=? WHERE id=?`,
      [stream, learner.full_name, regId]
    );

    let written = 0;
    const markValues = [...source.marks];
    while (markValues.length < subjects.length) markValues.push("X");
    for (let i = 0; i < subjects.length; i += 1) {
      const val = markValues[i] == null || markValues[i] === "" ? "X" : markValues[i];
      if (await upsertMark(BATCH_ID, learner.id, regId, subjects[i], val)) written += 1;
    }
    summary.marks_written += written;
    summary.fixed.push({ name: learner.full_name, source: sourceLabel, marks: written, stream });
  }

  let moderation = null;
  if (rebuildMod && summary.fixed.length) {
    moderation = await wf.processModeration(query, WANYAMA, BATCH_ID, { incremental: false }, USER_ID);
    await wf.generateMeritList(query, WANYAMA, BATCH_ID, USER_ID);
  }

  const after = await query(
    `SELECT COUNT(DISTINCT learner_id) learners, COUNT(*) marks
     FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [WANYAMA, BATCH_ID]
  );
  const full = await query(
    `SELECT COUNT(*) n FROM (
       SELECT learner_id FROM exam_marks_records WHERE institution_id=? AND batch_id=?
       GROUP BY learner_id HAVING COUNT(*)>=9
     ) t`,
    [WANYAMA, BATCH_ID]
  );

  process.stdout.write(JSON.stringify({
    parsed_pdf_total: parsed.summary.total_learners,
    targeted_fixed: summary.fixed.length,
    still_missing: summary.still_missing,
    marks_written: summary.marks_written,
    learners_with_marks: Number(after[0]?.learners || 0),
    total_marks: Number(after[0]?.marks || 0),
    learners_full_9: Number(full[0]?.n || 0),
    registered: missing.length + Number(full[0]?.n || 0),
    moderation: moderation ? { status: moderation.status } : null,
    fixed: summary.fixed
  }, null, 2));
  process.exit(summary.still_missing.length ? 1 : 0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
