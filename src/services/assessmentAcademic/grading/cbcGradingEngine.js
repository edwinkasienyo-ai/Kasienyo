"use strict";

const { buildLearningAreaLookup, resolveMarkKey } = require("../learningAreaLookup");

/** CBC eight-level bands — aligned with institutionMeritReportService.band8FromPct */
function band8FromPct(p) {
  const n = Number(p);
  if (n >= 90) return { code: "EE1", score: 8.0, label: "Exceeding Expectation 1" };
  if (n >= 75) return { code: "EE2", score: 7.0, label: "Exceeding Expectation 2" };
  if (n >= 58) return { code: "ME1", score: 6.0, label: "Meeting Expectation 1" };
  if (n >= 41) return { code: "ME2", score: 5.0, label: "Meeting Expectation 2" };
  if (n >= 31) return { code: "AE1", score: 4.0, label: "Approaching Expectation 1" };
  if (n >= 21) return { code: "AE2", score: 3.0, label: "Approaching Expectation 2" };
  if (n >= 11) return { code: "BE1", score: 2.0, label: "Below Expectation 1" };
  if (n >= 1) return { code: "BE2", score: 1.0, label: "Below Expectation 2" };
  return { code: "—", score: 0, label: "No score" };
}

function isNumericMark(val) {
  if (val == null || val === "" || val === "—" || val === "-") return false;
  const s = String(val).trim().toUpperCase();
  if (s === "X" || s === "Y" || s === "I") return false;
  return Number.isFinite(Number(val));
}

function meanPctFromMarks(marksObj, lookup, learningAreas) {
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

/**
 * @param {object} marksData { marks: {}, learningAreas: [], markKeys: [] }
 */
function grade(marksData = {}, options = {}) {
  const marks = marksData.marks || marksData;
  const markKeys = marksData.markKeys || Object.keys(marks);
  const lookup = buildLearningAreaLookup(markKeys, options.extraAliases);
  const learningAreas = marksData.learningAreas || markKeys;
  const meanPct = meanPctFromMarks(marks, lookup, learningAreas);
  const band = meanPct != null ? band8FromPct(meanPct) : { code: "—", score: 0, label: "No score" };
  const byLa = {};
  for (const la of learningAreas) {
    const key = resolveMarkKey(lookup, la) || la;
    const raw = marks[key];
    byLa[la] = isNumericMark(raw) ? band8FromPct(Number(raw)) : { code: "—", score: 0, label: "No score" };
  }
  return {
    curriculum: "CBC",
    meanPct,
    overallBand: band,
    totalPoints: band.score,
    byLearningArea: byLa,
    lookupSize: lookup.size
  };
}

function rank(learners = [], options = {}) {
  const scored = learners.map((row) => {
    const result = grade(row, options);
    return { ...row, _gradeResult: result, _sortKey: result.totalPoints ?? 0, _mean: result.meanPct ?? -1 };
  });
  scored.sort((a, b) => {
    if (b._sortKey !== a._sortKey) return b._sortKey - a._sortKey;
    return (b._mean ?? -1) - (a._mean ?? -1);
  });
  return scored.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

module.exports = { grade, rank, band8FromPct, isNumericMark, meanPctFromMarks };
