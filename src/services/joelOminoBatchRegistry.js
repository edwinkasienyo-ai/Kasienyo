"use strict";

/** Joel Omino Comprehensive School — official examination batch register. */
const JOEL_OMINO_BATCHES = Object.freeze({
  "26-27-01-ET-ALL-001": {
    batch_number: "26-27-01-ET-ALL-001",
    academic_year: "2026/2027",
    term: "Term 1",
    exam_type: "End Term",
    exam_session: "End Term",
    grade: "All",
    grades_label: "Grade 1 — Grade 9",
    title: "Institution Assessment Merit List and Performance for Grade 1–9",
    report_layout: "joel-grade9",
    status: "active",
    has_marks: true
  },
  "26-27-02-HS-9-001": {
    batch_number: "26-27-02-HS-9-001",
    institution_code: "042/CS/001",
    institution_letter: "B",
    academic_year: "2026/2027",
    term: "Term 2",
    exam_type: "Head Start",
    exam_session: "Head Start",
    grade: "Grade 9",
    grades_label: "Grade 9",
    title: "Institution Assessment Merit List and Performance for Grade 9",
    report_layout: "joel-grade9",
    status: "active",
    has_marks: true
  },
  "26-27-02-MT-ALL-001": {
    batch_number: "26-27-02-MT-ALL-001",
    institution_code: "042/CS/001",
    institution_letter: "C",
    academic_year: "2026/2027",
    term: "Term 2",
    exam_type: "Mid Term",
    exam_session: "Mid Term",
    grade: "All",
    grades_label: "Grade 1 — Grade 9",
    title: "Institution Assessment Merit List and Performance for Grade 1–9",
    report_layout: "joel-grade9",
    status: "active",
    has_marks: true,
    entry_open: true
  },
  "26-27-02-ET-SEL-001": {
    batch_number: "26-27-02-ET-SEL-001",
    institution_code: "042/CS/001",
    institution_letter: "A",
    academic_year: "2026/2027",
    term: "Term 2",
    exam_type: "End Term",
    exam_session: "End Term 2",
    grade: "Selected",
    grades_label: "Grade 1 — Grade 9",
    title: "End Term 2 — Selected Grades (Joel Omino)",
    report_layout: "joel-grade9",
    status: "active",
    has_marks: true,
    entry_open: true,
    batch_mode: "selected_grades",
    mandatory: true
  },
  "26-27-02-ET-ALL-001": {
    batch_number: "26-27-02-ET-ALL-001",
    institution_code: "042/CS/001",
    institution_letter: "D",
    academic_year: "2026/2027",
    term: "Term 2",
    exam_type: "End Term",
    exam_session: "End Term All Grades",
    grade: "All",
    grades_label: "Grade 1 — Grade 9",
    title: "End Term 2 — All Grades",
    report_layout: "joel-grade9",
    status: "active",
    has_marks: false
  }
});

function resolveJoelOminoBatch(batchNumber) {
  const key = String(batchNumber || "").trim();
  if (!key) return null;
  if (JOEL_OMINO_BATCHES[key]) return JOEL_OMINO_BATCHES[key];
  const upper = key.toUpperCase();
  for (const [k, spec] of Object.entries(JOEL_OMINO_BATCHES)) {
    if (k.toUpperCase() === upper) return spec;
  }
  return null;
}

function joelOminoBatchList() {
  return Object.values(JOEL_OMINO_BATCHES);
}

function joelOminoInstitutionBatchCode(specOrBatch, institutionCode = "042/CS/001") {
  const { buildInstitutionCodedBatchNumber, compactBatchNumber } = require("../utils/batchNumberFormat");
  const spec = specOrBatch?.batch_number ? specOrBatch : null;
  const batch = specOrBatch?.batch_json ? specOrBatch : null;
  const bn = String(spec?.batch_number || batch?.batch_number || "");
  const letter = String(spec?.institution_letter || batch?.batch_json?.institution_letter || "").trim();
  const code = String(spec?.institution_code || batch?.batch_json?.institution_code || institutionCode).trim();
  const compact = compactBatchNumber(bn, code);
  if (letter && compact) return buildInstitutionCodedBatchNumber(code, letter, compact);
  return bn;
}

module.exports = {
  JOEL_OMINO_BATCHES,
  resolveJoelOminoBatch,
  joelOminoBatchList,
  joelOminoInstitutionBatchCode
};
