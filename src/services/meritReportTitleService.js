"use strict";

/**
 * Spec v2 Section 8 — scope-aware merit report titles.
 */

function gradeNum(grade) {
  const m = String(grade || "").match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function normalizeStreamLabel(stream) {
  const s = String(stream || "").trim();
  if (!s || /^all$/i.test(s)) return "";
  const codeMap = { B: "Blue", O: "Orange", V: "Violet", Y: "Yellow" };
  if (s.length === 1 && codeMap[s.toUpperCase()]) return codeMap[s.toUpperCase()];
  return s.replace(/\bstream\b/i, "").trim();
}

function buildMeritReportTitle(scope = {}) {
  const level = String(scope.level || "institution").toLowerCase();
  const section = String(scope.section || "general").toLowerCase();
  const gNum = gradeNum(scope.grade);
  const gradeLabel = gNum ? `GRADE ${gNum}` : String(scope.grade || "").toUpperCase();
  const streamLabel = normalizeStreamLabel(scope.stream);
  const streamPart = streamLabel ? `${streamLabel.toUpperCase()} STREAM` : "ALL LEARNERS";

  if (level === "learner" || scope.learnerName) {
    const name = String(scope.learnerName || "LEARNER").toUpperCase();
    const adm = scope.admissionNo ? ` (${scope.admissionNo})` : "";
    return `${name}${adm} — ${gradeLabel} — ${streamLabel || "STREAM"} — INDIVIDUAL PERFORMANCE REPORT`;
  }

  if (section === "analytics") {
    return streamLabel
      ? `${gradeLabel} — ${streamPart} — COMPREHENSIVE ANALYTICS`
      : `${gradeLabel} — ALL STREAMS — COMPREHENSIVE ANALYTICS`;
  }

  if (section === "top") {
    return `${gradeLabel} — ${streamPart} — TOP PERFORMERS`;
  }

  if (level === "stream" && streamLabel) {
    return `${gradeLabel} — ${streamPart} — GENERAL PERFORMANCE`;
  }

  if (level === "grade" && gNum) {
    return `${gradeLabel} — ALL LEARNERS — GENERAL PERFORMANCE`;
  }

  if (scope.batchNumber) {
    return `INSTITUTION ASSESSMENT MERIT LIST — BATCH ${scope.batchNumber}`;
  }

  return "INSTITUTION ASSESSMENT MERIT LIST — ALL GRADES";
}

module.exports = {
  buildMeritReportTitle,
  normalizeStreamLabel
};
