#!/usr/bin/env node
"use strict";
/**
 * Import Wanyama ET2 provisional merit PDF — wipe batch marks and reload exactly.
 * Usage:
 *   node scripts/import-wanyama-provisional-pdf.js
 *   node scripts/import-wanyama-provisional-pdf.js "C:/path/to/pdf.pdf" --rebuild-moderation
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { parseWanyamaProvisionalPdf } = require("../src/services/wanyamaProvisionalMeritParser");
const wf = require("../src/services/examWorkflowPipelineService");

const WANYAMA = Number(process.env.WANYAMA_INSTITUTION_ID || 4);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const BATCH_ID = 58;
const DEFAULT_PDF = "C:/Users/PSC-0013/Downloads/THE Provisional Merit List 26-27-02-ET-SEL-001.pdf";

const pdfPath = process.argv.find((a) => a.endsWith(".pdf")) || DEFAULT_PDF;
const rebuildMod = process.argv.includes("--rebuild-moderation");

async function resolveBatch() {
  const rows = await query(
    `SELECT id, batch_number FROM exam_batch_numbers
     WHERE institution_id=? AND id=? LIMIT 1`,
    [WANYAMA, BATCH_ID]
  );
  if (!rows[0]) throw new Error("Wanyama ET2 batch not found (expected id 58)");
  return rows[0];
}

async function ensureRegistration(batchId, learner, grade) {
  const byBatch = await query(
    `SELECT id FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [WANYAMA, batchId, learner.id]
  );
  if (byBatch[0]?.id) return Number(byBatch[0].id);

  const bySession = await query(
    `SELECT id, batch_id FROM exam_candidate_registrations
     WHERE institution_id=? AND session_id=? AND learner_id=? LIMIT 1`,
    [WANYAMA, 1, learner.id]
  );
  if (bySession[0]?.id) {
    await query(
      `UPDATE exam_candidate_registrations
       SET batch_id=?, learner_name=?, admission_number=?, grade=?, stream=?, status='registered', updated_at=NOW()
       WHERE id=? AND institution_id=?`,
      [batchId, learner.full_name, learner.admission_number || "", grade, learner.stream || "A",
        bySession[0].id, WANYAMA]
    );
    return Number(bySession[0].id);
  }

  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [WANYAMA, batchId, learner.id, learner.full_name, learner.admission_number || "",
      grade, learner.stream || "A", "registered", 1]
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
      JSON.stringify({ source: "wanyama-provisional-pdf-2026-08-07", imported_at: new Date().toISOString() })
    ]
  );
  return true;
}

function matchLearner(name, learners) {
  const target = normalizeName(name);
  const exact = learners.find((l) => normalizeName(l.full_name) === target);
  if (exact) return exact;
  const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
  return matchParsedLearnerToDb({ full_name: name, stream: "A" }, learners)
    || matchParsedLearnerToDb({ full_name: name }, learners);
}

function normalizeName(name) {
  return String(name || "").replace(/\s+/g, " ").trim().toUpperCase();
}

(async () => {
  console.log("[IMIS] Parsing Wanyama PDF:", pdfPath);
  const parsed = await parseWanyamaProvisionalPdf(pdfPath);
  const jsonPath = path.join(__dirname, "data", "wanyama-provisional-et2-2026-08-07.json");
  fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
  fs.writeFileSync(jsonPath, JSON.stringify(parsed, null, 2));
  console.log("[IMIS] Parsed:", parsed.summary);

  const batch = await resolveBatch();
  const batchId = Number(batch.id);
  console.log("[IMIS] Batch:", batch.batch_number, "id", batchId);

  await query(`DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=?`, [WANYAMA, batchId]);
  await query(
    `DELETE FROM academic_marks WHERE institution_id=? AND exam_type LIKE '%End Term%' AND term='Term 2'`,
    [WANYAMA]
  );

  const summary = { batch_id: batchId, by_grade: {}, marks_written: 0, learners_matched: 0, unmatched: [] };

  for (const gradeNum of [9, 8, 7]) {
    const block = parsed.grades[gradeNum];
    const grade = block.grade;
    const subjects = parsed.subjects;
    const dbLearners = await query(
      `SELECT id, full_name, admission_number, grade, stream FROM learners
       WHERE institution_id=? AND grade=? AND COALESCE(status,'active')='active'`,
      [WANYAMA, grade]
    );
    const gradeSummary = { parsed: block.learners.length, matched: 0, marks: 0, unmatched: [] };
    for (const row of block.learners) {
      const learner = matchLearner(row.name, dbLearners);
      if (!learner) {
        gradeSummary.unmatched.push(row.name);
        summary.unmatched.push({ grade, name: row.name });
        continue;
      }
      gradeSummary.matched += 1;
      summary.learners_matched += 1;
      const regId = await ensureRegistration(batchId, learner, grade);
      for (let i = 0; i < subjects.length; i += 1) {
        if (await upsertMark(batchId, learner.id, regId, subjects[i], row.marks[i])) {
          gradeSummary.marks += 1;
          summary.marks_written += 1;
        }
      }
    }
    summary.by_grade[gradeNum] = gradeSummary;
  }

  let moderation = null;
  let merit = null;
  if (rebuildMod) {
    moderation = await wf.processModeration(query, WANYAMA, batchId, { incremental: false }, USER_ID);
    merit = await wf.generateMeritList(query, WANYAMA, batchId, USER_ID);
  }

  await query(
    `UPDATE exam_batch_numbers SET status='active', updated_at=NOW() WHERE id=? AND institution_id=?`,
    [batchId, WANYAMA]
  ).catch(() => null);

  const markCount = await query(
    `SELECT COUNT(*) n FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [WANYAMA, batchId]
  );

  process.stdout.write(JSON.stringify({
    ...summary,
    school_mean_pdf: parsed.school_mean_pct,
    total_enrolled_pdf: parsed.total_enrolled,
    marks_in_db: Number(markCount[0]?.n || 0),
    json_cache: jsonPath,
    moderation: moderation ? { status: moderation.status } : null,
    merit_generated: Boolean(merit)
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
