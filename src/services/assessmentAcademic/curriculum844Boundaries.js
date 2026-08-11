"use strict";

/**
 * KCSE-style 12-point subject grading (points, mark range, letter grade).
 * Boundaries may be overridden per institution/batch when performance shifts.
 * Default from KNEC-style table (80–100 A / 12 pts … 0–29 E / 1 pt).
 */
const DEFAULT_KCSE_BOUNDARIES = [
  { points: 12, min: 80, max: 100, grade: "A" },
  { points: 11, min: 75, max: 79, grade: "A-" },
  { points: 10, min: 70, max: 74, grade: "B+" },
  { points: 9, min: 65, max: 69, grade: "B" },
  { points: 8, min: 60, max: 64, grade: "B-" },
  { points: 7, min: 55, max: 59, grade: "C+" },
  { points: 6, min: 50, max: 54, grade: "C" },
  { points: 5, min: 45, max: 49, grade: "C-" },
  { points: 4, min: 40, max: 44, grade: "D+" },
  { points: 3, min: 35, max: 39, grade: "D" },
  { points: 2, min: 30, max: 34, grade: "D-" },
  { points: 1, min: 0, max: 29, grade: "E" }
];

function normalizeBoundaries(raw) {
  if (!Array.isArray(raw) || !raw.length) return DEFAULT_KCSE_BOUNDARIES;
  return raw
    .map((row) => ({
      points: Number(row.points),
      min: Number(row.min),
      max: Number(row.max),
      grade: String(row.grade || "").trim()
    }))
    .filter((row) => row.grade && Number.isFinite(row.min))
    .sort((a, b) => b.min - a.min);
}

function gradeFromPct(pct, boundaries = DEFAULT_KCSE_BOUNDARIES) {
  const n = Number(pct);
  if (!Number.isFinite(n)) return { points: 0, grade: "—", label: "No score", min: null, max: null };
  const rows = normalizeBoundaries(boundaries);
  for (const row of rows) {
    const max = Number.isFinite(row.max) ? row.max : 100;
    if (n >= row.min && n <= max) {
      return { points: row.points, grade: row.grade, label: `Grade ${row.grade}`, min: row.min, max: max };
    }
    if (n >= row.min && row.min === rows[rows.length - 1]?.min) {
      return { points: row.points, grade: row.grade, label: `Grade ${row.grade}`, min: row.min, max: max };
    }
  }
  const last = rows[rows.length - 1];
  return last
    ? { points: last.points, grade: last.grade, label: `Grade ${last.grade}`, min: last.min, max: last.max }
    : { points: 0, grade: "E", label: "Grade E", min: 0, max: 29 };
}

module.exports = {
  DEFAULT_KCSE_BOUNDARIES,
  normalizeBoundaries,
  gradeFromPct
};
