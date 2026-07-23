"use strict";

/**
 * Shared merit-list calculation rules (THE-IMIS Spec v2 Section 4).
 * All merit surfaces must use these helpers — no module-local % formulas.
 */

const INCOMPLETE_MISSING_LA_THRESHOLD = 3;
const MAX_MARKS_PER_LA = 100;

/** Section 4.8 — single remark lookup keyed by PL (eight-level band). */
const MERIT_REMARK_BY_PL = Object.freeze({
  EE1: "Outstanding",
  EE2: "Outstanding",
  ME1: "Excellent",
  ME2: "Very Good",
  AE1: "Good",
  AE2: "Fair",
  BE1: "Needs Improvement",
  BE2: "Needs Improvement",
  INC: "Incomplete Record"
});

function roundDisplayPct(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

/**
 * Section 4.1 — learner % uses full curriculum denominator (never attempted-only).
 * @param {number} grandTotal Sum of scored LA totals (missing/X count as 0)
 * @param {number} curriculumLaCount LA slots in denominator (Y-cancelled LAs excluded)
 */
function learnerPctFromGrandTotal(grandTotal, curriculumLaCount) {
  const total = Number(grandTotal);
  const count = Number(curriculumLaCount);
  if (!Number.isFinite(total) || !Number.isFinite(count) || count <= 0) return 0;
  return roundDisplayPct((total / (count * MAX_MARKS_PER_LA)) * 100);
}

function meritRemarkFromPl(plCode) {
  const code = String(plCode || "").trim().toUpperCase();
  if (code === "Y") return "Cancelled";
  if (code === "X") return "Absent";
  return MERIT_REMARK_BY_PL[code] || MERIT_REMARK_BY_PL.INC;
}

function isIncompleteMeritRecord(missingOrAbsentLaCount) {
  return Number(missingOrAbsentLaCount) >= INCOMPLETE_MISSING_LA_THRESHOLD;
}

/** Section 4.3 — stream mean = mean of learner % values (Sat only). */
function streamMeanFromLearnerPcts(pcts) {
  const vals = (pcts || []).map(Number).filter((n) => Number.isFinite(n));
  if (!vals.length) return null;
  return roundDisplayPct(vals.reduce((a, b) => a + b, 0) / vals.length);
}

/** Section 4.4 — grade mean = mean of all learner % in grade (all streams, Sat only). */
function gradeMeanFromLearnerPcts(pcts) {
  return streamMeanFromLearnerPcts(pcts);
}

/** Section 4.5 — school mean = mean of all learner % institution-wide (Sat only). */
function schoolMeanFromLearnerPcts(pcts) {
  return streamMeanFromLearnerPcts(pcts);
}

/** Section 4.2 — subject mean with auditable denominator. */
function subjectMeanFromScores(scores) {
  const vals = (scores || []).map(Number).filter((n) => Number.isFinite(n));
  if (!vals.length) return { mean: null, learnerCount: 0 };
  return {
    mean: roundDisplayPct(vals.reduce((a, b) => a + b, 0) / vals.length),
    learnerCount: vals.length
  };
}

/** Section 4.9 — marks-entry completion from expected vs missing cells. */
function marksEntryCompletionPct(expectedCells, missingCells) {
  const expected = Number(expectedCells);
  const missing = Number(missingCells);
  if (!Number.isFinite(expected) || expected <= 0) return null;
  return roundDisplayPct(((expected - Math.max(0, missing)) / expected) * 100);
}

/** Attendance completion = sat / registered (Section 3). */
function attendanceCompletionPct(sat, registered) {
  const s = Number(sat);
  const r = Number(registered);
  if (!Number.isFinite(r) || r <= 0) return null;
  return roundDisplayPct((Math.max(0, s) / r) * 100);
}

module.exports = {
  INCOMPLETE_MISSING_LA_THRESHOLD,
  MAX_MARKS_PER_LA,
  MERIT_REMARK_BY_PL,
  roundDisplayPct,
  learnerPctFromGrandTotal,
  meritRemarkFromPl,
  isIncompleteMeritRecord,
  streamMeanFromLearnerPcts,
  gradeMeanFromLearnerPcts,
  schoolMeanFromLearnerPcts,
  subjectMeanFromScores,
  marksEntryCompletionPct,
  attendanceCompletionPct
};
