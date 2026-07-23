#!/usr/bin/env node
"use strict";

/** Survey marks/moderation/merit per grade across all Joel Omino official batches. */

require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCHES = [
  "26-27-01-ET-ALL-001",
  "26-27-02-HS-9-001",
  "26-27-02-MT-ALL-001"
];

function countGrades(rows, gradeKey = "grade") {
  const out = {};
  rows.forEach((r) => {
    const g = r[gradeKey] || "?";
    out[g] = (out[g] || 0) + 1;
  });
  return out;
}

async function surveyBatch(batchNumber) {
  const batchRows = await query(
    `SELECT id, exam_session, term FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, batchNumber]
  ).catch(() => []);
  if (!batchRows.length) return { batchNumber, error: "not found" };
  const batchId = batchRows[0].id;

  const emrRows = await query(
    `SELECT DISTINCT m.learner_id, COALESCE(l.grade, l.form_name) AS grade
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id
     WHERE m.institution_id=? AND m.batch_id=?
       AND (m.marks IS NOT NULL OR m.special_code IN ('X','Y'))`,
    [JOEL_INST, batchId]
  ).catch(() => []);

  const nomRow = await query(
    `SELECT COUNT(*) AS c FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND status IN ('registered','confirmed')`,
    [JOEL_INST, batchId]
  ).catch(() => [{ c: 0 }]);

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

  return {
    batchNumber,
    session: batchRows[0].exam_session,
    term: batchRows[0].term,
    nominalRegistered: Number(nomRow[0]?.c || 0),
    examMarksRecords: { learners: emrRows.length, byGrade: countGrades(emrRows) },
    moderation: { learners: modCount, byGrade: modGrades }
  };
}

async function main() {
  console.log(`[IMIS] Joel Omino batch survey — institution #${JOEL_INST}\n`);
  for (const bn of BATCHES) {
    const s = await surveyBatch(bn);
    console.log(`=== ${s.batchNumber} (${s.session || "?"} · ${s.term || "?"}) ===`);
    if (s.error) { console.log("  NOT FOUND\n"); continue; }
    console.log(`  Nominal roll: ${s.nominalRegistered}`);
    console.log(`  exam_marks_records: ${s.examMarksRecords.learners} learners`);
    console.log(JSON.stringify(s.examMarksRecords.byGrade, null, 2));
    console.log(`  moderation snapshot: ${s.moderation.learners} learners`);
    console.log(JSON.stringify(s.moderation.byGrade, null, 2));
    console.log("");
  }
  process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
