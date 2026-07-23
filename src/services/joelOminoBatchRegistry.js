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

module.exports = {
  JOEL_OMINO_BATCHES,
  resolveJoelOminoBatch,
  joelOminoBatchList
};
