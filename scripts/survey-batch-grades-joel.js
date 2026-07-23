#!/usr/bin/env node
"use strict";

/**
 * Survey where batch marks live — per grade counts in:
 *   exam_marks_records, moderation snapshot, merit list JSON, academic_marks
 *
 * Usage:
 *   node scripts/survey-batch-grades-joel.js --batch 26-27-02-MT-ALL-001
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
function arg(name) { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; }
const BATCH_NO = arg("--batch") || "26-27-02-MT-ALL-001";

function gradeNum(g) { const m = String(g || "").match(/(\d+)/); return m ? Number(m[1]) : null; }
function countByGrade(rows, gradeKey = "grade") {
  const out = {};
  rows.forEach((r) => {
    const g = r[gradeKey] || "?";
    out[g] = (out[g] || 0) + 1;
  });
  return out;
}

async function main() {
  console.log(`[IMIS] Batch marks survey — ${BATCH_NO} (institution #${JOEL_INST})`);

  const batchRows = await query(
    `SELECT id, batch_number, grade, exam_session, term, academic_year, batch_json
     FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, BATCH_NO]
  );
  if (!batchRows.length) { console.error("[IMIS] Batch not found."); process.exit(1); }
  const batch = batchRows[0];
  const batchId = Number(batch.id);
  let bj = batch.batch_json;
  if (typeof bj === "string") { try { bj = JSON.parse(bj); } catch { bj = {}; } }
  const examType = batch.exam_session || bj?.exam_type || "Mid Term";
  const term = batch.term || bj?.term || "Term 2";
  const yearMatch = String(batch.academic_year || bj?.academic_year || "").match(/(\d{4})/);
  const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();

  console.log(`[IMIS] Batch #${batchId}: ${examType} · ${term} · ${year}`);

  const learners = await query(
    `SELECT id, full_name, grade, stream FROM learners WHERE institution_id=?`, [JOEL_INST]
  );
  const meta = new Map(learners.map((l) => [Number(l.id), l]));

  const emrRows = await query(
    `SELECT DISTINCT m.learner_id, COALESCE(l.grade, l.form_name) AS grade
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id=? AND m.batch_id=?
       AND (m.marks IS NOT NULL OR m.special_code IN ('X','Y'))`,
    [JOEL_INST, batchId]
  ).catch(() => []);
  const emrGrades = {};
  emrRows.forEach((r) => {
    const g = r.grade || meta.get(Number(r.learner_id))?.grade || "?";
    emrGrades[g] = (emrGrades[g] || 0) + 1;
  });
  console.log(`\n[exam_marks_records] learners: ${emrRows.length}`);
  console.log(JSON.stringify(emrGrades, null, 2));

  const modRows = await query(
    `SELECT marks_json FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [JOEL_INST, batchId]
  ).catch(() => []);
  let modGrades = {};
  let modCount = 0;
  if (modRows[0]?.marks_json) {
    let json = modRows[0].marks_json;
    if (typeof json === "string") { try { json = JSON.parse(json); } catch { json = null; } }
    (json?.learners || []).forEach((l) => {
      modCount += 1;
      const g = l.grade || "?";
      modGrades[g] = (modGrades[g] || 0) + 1;
    });
  }
  console.log(`\n[moderation snapshot] learners: ${modCount}`);
  console.log(JSON.stringify(modGrades, null, 2));

  const meritRows = await query(
    `SELECT list_json FROM exam_merit_lists WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [JOEL_INST, batchId]
  ).catch(() => []);
  let meritGrades = {};
  let meritCount = 0;
  if (meritRows[0]?.list_json) {
    let json = meritRows[0].list_json;
    if (typeof json === "string") { try { json = JSON.parse(json); } catch { json = null; } }
    (json?.entries || []).forEach((e) => {
      meritCount += 1;
      const g = e.grade || "?";
      meritGrades[g] = (meritGrades[g] || 0) + 1;
    });
  }
  console.log(`\n[merit list JSON] entries: ${meritCount}`);
  console.log(JSON.stringify(meritGrades, null, 2));

  const amRows = await query(
    `SELECT DISTINCT a.learner_id, l.grade
     FROM academic_marks a
     JOIN learners l ON l.id = a.learner_id AND l.institution_id = a.institution_id
     WHERE a.institution_id=? AND a.exam_type=? AND a.term=?
       AND (a.year=? OR a.year IS NULL)`,
    [JOEL_INST, examType, term, year]
  ).catch(() => []);
  const amGrades = {};
  amRows.forEach((r) => {
    const g = r.grade || "?";
    amGrades[g] = (amGrades[g] || 0) + 1;
  });
  console.log(`\n[academic_marks] learners (${examType} · ${term} · ${year}): ${amRows.length}`);
  console.log(JSON.stringify(amGrades, null, 2));

  const report = {
    batch: BATCH_NO, batch_id: batchId, examType, term, year,
    exam_marks_records: { total: emrRows.length, by_grade: emrGrades },
    moderation: { total: modCount, by_grade: modGrades },
    merit_list: { total: meritCount, by_grade: meritGrades },
    academic_marks: { total: amRows.length, by_grade: amGrades }
  };
  const outPath = path.join(__dirname, "data", "batch-grades-survey.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`\n[IMIS] Report: ${outPath}`);

  const emrGradeNums = Object.keys(emrGrades).map(gradeNum).filter(Boolean).sort((a, b) => a - b);
  const amGradeNums = Object.keys(amGrades).map(gradeNum).filter(Boolean).sort((a, b) => a - b);
  if (amGradeNums.length > emrGradeNums.length) {
    console.log("\n[IMIS] NOTE: academic_marks has MORE grades than exam_marks_records for this batch.");
    console.log("[IMIS] Run: node scripts/restore-batch-marks-from-academic-joel.js --batch " + BATCH_NO);
  }
  process.exit(0);
}

main().catch((err) => { console.error("[IMIS] Survey failed:", err.message || err); process.exit(1); });
