#!/usr/bin/env node
"use strict";
/**
 * Rebuild Joel/Wanyama canonical batch numbers with institution prefix, term code, and serial letters A/B/C…
 * Usage: node scripts/fix-joel-canonical-batch-letters.js [--apply]
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const {
  buildInstitutionCodedBatchNumber,
  buildCompactExamSuffix,
  fetchInstitutionPrefix,
  parseBatchJson,
  letterToIndex
} = require("../src/utils/batchNumberFormat");

const APPLY = process.argv.includes("--apply");

const JOEL_SPECS = [
  { id: 57, letter: "A", academic_year: "2026/2027", term: "Term 1", exam_session: "End Term", grade: "All", gradeCode: "ALL" },
  { id: 32, letter: "B", academic_year: "2026/2027", term: "Term 2", exam_session: "Head Start", grade: "Grade 9", gradeCode: "G9" },
  { id: 84, letter: "A", academic_year: "2026/2027", term: "Term 2", exam_session: "Mid Term", grade: "All", gradeCode: "ALL" },
  { id: 56, letter: "C", academic_year: "2026/2027", term: "Term 2", exam_session: "End Term 2", grade: "All", gradeCode: "SEL" }
];

const WANYAMA_SPEC = {
  id: 58,
  letter: "A",
  academic_year: "2026/2027",
  term: "Term 2",
  exam_session: "End Term 2",
  grade: "Grade 7-9",
  gradeCode: "G789"
};

async function rebuild(institutionId, spec) {
  const prefix = await fetchInstitutionPrefix(query, institutionId);
  const compact = buildCompactExamSuffix({
    academicYear: spec.academic_year,
    term: spec.term,
    examSession: spec.exam_session,
    gradeCode: spec.gradeCode
  });
  const batch_number = buildInstitutionCodedBatchNumber(prefix, spec.letter, compact);
  const rows = await query(`SELECT batch_json FROM exam_batch_numbers WHERE id=? AND institution_id=?`, [
    spec.id,
    institutionId
  ]);
  const bj = parseBatchJson(rows[0] || {});
  const nextJson = {
    ...bj,
    academic_year: spec.academic_year,
    term: spec.term,
    exam_session: spec.exam_session,
    grade: spec.grade,
    batch_serial_letter: spec.letter,
    batch_serial_index: letterToIndex(spec.letter),
    compact_batch_number: compact,
    institution_prefix: prefix,
    _serial_migrated: true,
    _term_in_number: true
  };
  if (APPLY) {
    await query(
      `UPDATE exam_batch_numbers SET batch_number=?, academic_year=?, term=?, exam_session=?, grade=?, batch_json=?, updated_at=NOW()
       WHERE id=? AND institution_id=?`,
      [
        batch_number,
        spec.academic_year,
        spec.term,
        spec.exam_session,
        spec.grade,
        JSON.stringify(nextJson),
        spec.id,
        institutionId
      ]
    );
  }
  return { id: spec.id, batch_number, letter: spec.letter, compact, term: compact.split("-")[2] };
}

(async () => {
  console.log(`[fix-batch-letters] ${APPLY ? "APPLY" : "DRY-RUN"}\n`);
  for (const spec of JOEL_SPECS) {
    const u = await rebuild(3, spec);
    console.log(`Joel ${u.id}: ${u.batch_number} (term ${u.term}, letter ${u.letter})`);
  }
  const w = await rebuild(4, WANYAMA_SPEC);
  console.log(`Wanyama ${w.id}: ${w.batch_number} (term ${w.term}, letter ${w.letter})`);

  const verify = await query(
    `SELECT id, institution_id, batch_number, term, status FROM exam_batch_numbers WHERE institution_id IN (3,4) ORDER BY institution_id, id`
  );
  console.log("\nVerify:", JSON.stringify(verify, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
