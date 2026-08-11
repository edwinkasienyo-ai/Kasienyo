#!/usr/bin/env node
"use strict";
/** Rebuild batch numbers: institution · year · term · district · session · grade */
require("dotenv").config();
const { query } = require("../src/config/db");
const {
  buildInstitutionCodedBatchNumber,
  buildCompactExamSuffix,
  fetchInstitutionPrefix,
  parseBatchJson,
  letterToIndex,
  extractSerialLetter,
  formatGradeCode
} = require("../src/utils/batchNumberFormat");

function gradeSuffix(row) {
  const g = String(row.grade || "").trim();
  if (/^grade\s*9$/i.test(g) && /head/i.test(row.exam_session || "")) return "G9";
  if (/^selected$/i.test(g) && /g7|g8|g9|789/i.test(row.batch_number || "")) {
    const m = String(row.batch_number || "").match(/G789|G7|G8|G9/i);
    if (m) return m[0].toUpperCase();
    return "G789";
  }
  return formatGradeCode(g);
}

async function rebuildBatch(row) {
  const prefix = await fetchInstitutionPrefix(query, row.institution_id);
  const bj = parseBatchJson(row);
  const letter = extractSerialLetter(row) || bj.batch_serial_letter || "A";
  const gradeCode = bj.compact_batch_number?.split("-").pop();
  const tailGrade = /^0[1-3]$/.test(String(gradeCode)) ? null : gradeCode;
  const compact = buildCompactExamSuffix({
    academicYear: row.academic_year || bj.academic_year,
    term: row.term || bj.term,
    examSession: row.exam_session || bj.exam_session,
    grade: row.grade || bj.grade,
    gradeCode: tailGrade && !["ALL", "SEL", "ET", "HS", "MT"].includes(tailGrade)
      ? tailGrade
      : gradeSuffix(row) === "G789" ? "G789" : undefined
  });
  const batch_number = buildInstitutionCodedBatchNumber(prefix, letter, compact);
  const nextJson = {
    ...bj,
    batch_serial_letter: letter,
    batch_serial_index: letterToIndex(letter),
    compact_batch_number: compact,
    institution_prefix: prefix,
    _serial_migrated: true,
    _term_in_number: true
  };
  await query(
    `UPDATE exam_batch_numbers SET batch_number=?, batch_json=?, updated_at=NOW() WHERE id=?`,
    [batch_number, JSON.stringify(nextJson), row.id]
  );
  return { id: row.id, batch_number, compact, letter, term: row.term };
}

(async () => {
  const rows = await query(
    `SELECT id, institution_id, batch_number, batch_json, academic_year, term, exam_session, grade
     FROM exam_batch_numbers ORDER BY institution_id, id`
  );
  console.log("Rebuilding batch numbers with explicit term segment…");
  for (const row of rows) {
    const u = await rebuildBatch(row);
    console.log(`  ${u.id}: ${u.batch_number} (term ${u.compact.split("-")[2]}, letter ${u.letter})`);
  }
  const verify = await query(`SELECT id, batch_number, term FROM exam_batch_numbers ORDER BY id`);
  console.log("\nVerify:", JSON.stringify(verify, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
