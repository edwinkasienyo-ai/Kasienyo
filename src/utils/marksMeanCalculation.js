"use strict";

/**
 * THE-IMIS mean calculation rules (Tier 1.9).
 * Rule A — learner curriculum total / percentage (full curriculum denominator).
 * Rule B — subject/stream mean (numeric scores only; X/Y/I excluded from denominator).
 */

const MAX_MARKS_PER_LA = 100;
const SPECIAL_EXCLUDE_FROM_SUBJECT_MEAN = new Set(["X", "Y", "I"]);

function roundDisplayPct(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function normalizeSpecialCode(code) {
  return String(code || "").trim().toUpperCase();
}

function isCancelledSpecial(code) {
  return normalizeSpecialCode(code) === "Y";
}

function isExcludedFromSubjectMean(code) {
  return SPECIAL_EXCLUDE_FROM_SUBJECT_MEAN.has(normalizeSpecialCode(code));
}

/**
 * Rule A — learner grand total and curriculum percentage.
 * @param {Array<{marks?: *, special_code?: string}>} scores
 * @param {number} expectedLaCount curriculum LA slots (Y-cancelled LAs excluded from count)
 * @returns {{ grandTotal: number, curriculumLaCount: number, meanPct: number, satLaCount: number, hasCancelled: boolean }}
 */
function computeLearnerCurriculumTotal(scores, expectedLaCount) {
  const list = Array.isArray(scores) ? scores : [];
  let grandTotal = 0;
  let satLaCount = 0;
  let hasCancelled = false;
  let curriculumLaCount = Number(expectedLaCount);

  if (!Number.isFinite(curriculumLaCount) || curriculumLaCount <= 0) {
    curriculumLaCount = list.filter((s) => !isCancelledSpecial(s?.special_code)).length;
  }

  list.forEach((entry) => {
    const code = normalizeSpecialCode(entry?.special_code);
    if (code === "Y") {
      hasCancelled = true;
      return;
    }
    if (code === "X" || code === "I") return;
    const raw = entry?.marks;
    if (raw == null || raw === "") return;
    const val = Number(raw);
    if (!Number.isFinite(val) || val < 0) return;
    grandTotal += val;
    if (val > 0) satLaCount += 1;
  });

  if (hasCancelled) {
    return { grandTotal: 0, curriculumLaCount, meanPct: 0, satLaCount: 0, hasCancelled: true };
  }

  const meanPct = curriculumLaCount > 0
    ? roundDisplayPct((grandTotal / (curriculumLaCount * MAX_MARKS_PER_LA)) * 100)
    : 0;

  return { grandTotal, curriculumLaCount, meanPct, satLaCount, hasCancelled: false };
}

/**
 * Rule B — subject/stream mean from learner records for one LA.
 * @param {Array<{marks?: *, special_code?: string}>} records
 * @returns {{ mean: number|null, learnerCount: number, excluded: number }}
 */
function computeSubjectStreamMean(records) {
  const vals = [];
  let excluded = 0;
  (records || []).forEach((rec) => {
    const code = normalizeSpecialCode(rec?.special_code);
    if (isExcludedFromSubjectMean(code)) {
      excluded += 1;
      return;
    }
    const raw = rec?.marks;
    if (raw == null || raw === "") return;
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    vals.push(n);
  });
  if (!vals.length) {
    return { mean: null, learnerCount: 0, excluded };
  }
  return {
    mean: roundDisplayPct(vals.reduce((a, b) => a + b, 0) / vals.length),
    learnerCount: vals.length,
    excluded
  };
}

/** Map moderation/subject score objects to Rule A input. */
function scoresFromSubjectMap(subjectMap, learningAreas) {
  return (learningAreas || []).map((la) => {
    const v = subjectMap?.[la];
    if (v === "X" || v === "Y" || v === "I") return { marks: null, special_code: String(v) };
    if (typeof v === "number" && Number.isFinite(v)) return { marks: v, special_code: null };
    return { marks: null, special_code: null };
  });
}

module.exports = {
  MAX_MARKS_PER_LA,
  SPECIAL_EXCLUDE_FROM_SUBJECT_MEAN,
  roundDisplayPct,
  computeLearnerCurriculumTotal,
  computeSubjectStreamMean,
  scoresFromSubjectMap,
  isExcludedFromSubjectMean,
  isCancelledSpecial
};
