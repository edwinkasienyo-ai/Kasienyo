"use strict";

const { buildLearningAreaLookup, resolveMarkKey } = require("../learningAreaLookup");
const { gradeFromPct, DEFAULT_KCSE_BOUNDARIES, normalizeBoundaries } = require("../curriculum844Boundaries");

function isNumericMark(val) {
  if (val == null || val === "" || val === "—" || val === "-") return false;
  const s = String(val).trim().toUpperCase();
  if (s === "X" || s === "Y" || s === "I") return false;
  return Number.isFinite(Number(val));
}

function meanFromMarks(marksObj, lookup, learningAreas) {
  let sum = 0;
  let count = 0;
  for (const la of learningAreas || Object.keys(marksObj || {})) {
    const key = resolveMarkKey(lookup, la) || la;
    const val = marksObj[key];
    if (!isNumericMark(val)) continue;
    sum += Number(val);
    count += 1;
  }
  return count ? sum / count : null;
}

function grade(marksData = {}, options = {}) {
  const marks = marksData.marks || marksData;
  const markKeys = marksData.markKeys || Object.keys(marks);
  const lookup = buildLearningAreaLookup(markKeys, options.extraAliases);
  const learningAreas = marksData.learningAreas || markKeys;
  const boundaries = normalizeBoundaries(options.boundaries844 || options.boundaries);
  const mean = meanFromMarks(marks, lookup, learningAreas);
  const overall = gradeFromPct(mean, boundaries);
  const byLa = {};
  for (const la of learningAreas) {
    const key = resolveMarkKey(lookup, la) || la;
    const raw = marks[key];
    byLa[la] = isNumericMark(raw) ? gradeFromPct(Number(raw), boundaries) : { points: 0, grade: "—", label: "No score" };
  }
  const totalPoints = Object.values(byLa).reduce((sum, row) => sum + (Number(row.points) || 0), 0);
  return {
    curriculum: "844",
    meanScore: mean,
    overallGrade: overall,
    totalPoints,
    byLearningArea: byLa,
    lookupSize: lookup.size,
    boundaries: boundaries.length ? boundaries : DEFAULT_KCSE_BOUNDARIES
  };
}

function rank(learners = [], options = {}) {
  const scored = learners.map((row) => {
    const result = grade(row, options);
    return {
      ...row,
      _gradeResult: result,
      _sortKey: result.totalPoints ?? 0,
      _mean: result.meanScore ?? -1
    };
  });
  scored.sort((a, b) => {
    if (b._sortKey !== a._sortKey) return b._sortKey - a._sortKey;
    return (b._mean ?? -1) - (a._mean ?? -1);
  });
  return scored.map((row, idx) => ({ ...row, rank: idx + 1, streamRank: idx + 1 }));
}

module.exports = {
  grade,
  rank,
  gradeFromPct,
  DEFAULT_KCSE_BOUNDARIES
};
