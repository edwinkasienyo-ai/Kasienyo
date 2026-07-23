"use strict";

/** Special mark codes: X=not done, Y=malpractice/cancelled, I=incomplete (window closed). */
const SPECIAL_CODES = Object.freeze(["X", "Y", "I"]);

const SQL_SPECIAL_IN = "('X','Y','I')";

function isSpecialMarkCode(v) {
  const c = String(v ?? "").trim().toUpperCase();
  return SPECIAL_CODES.includes(c);
}

/** True when a record counts as "mark filled" for progress / roster SQL. */
function markRecordFilled(rec) {
  if (!rec) return false;
  const code = String(rec.special_code || "").trim().toUpperCase();
  if (isSpecialMarkCode(code)) return true;
  const marks = rec.marks;
  if (marks == null || marks === "") return false;
  return true;
}

/** SQL fragment — optional table alias e.g. "m" → m.marks, m.special_code */
function sqlMarkFilled(alias = "") {
  const p = alias ? `${alias}.` : "";
  return `(${p}marks IS NOT NULL OR ${p}special_code IN ${SQL_SPECIAL_IN})`;
}

/** Legacy alias used in some queries that also exclude empty string marks */
function sqlMarkFilledNonEmpty(alias = "") {
  const p = alias ? `${alias}.` : "";
  return `((${p}marks IS NOT NULL AND ${p}marks <> '') OR ${p}special_code IN ${SQL_SPECIAL_IN})`;
}

module.exports = {
  SPECIAL_CODES,
  SQL_SPECIAL_IN,
  isSpecialMarkCode,
  markRecordFilled,
  sqlMarkFilled,
  sqlMarkFilledNonEmpty
};
