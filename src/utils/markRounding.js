"use strict";

/**
 * Round examination marks to nearest whole number (12.5 → 13, 8.5 → 9).
 * Used when parsing handwritten sheets and storing marks.
 */
function roundMarkToWhole(value) {
  if (value == null || value === "" || value === "-") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n < 0 || n > 100) return null;
  return Math.round(n);
}

module.exports = { roundMarkToWhole };
