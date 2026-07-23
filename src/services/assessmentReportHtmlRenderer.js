"use strict";

const fs = require("fs");
const path = require("path");

const CSS_PATH = path.join(__dirname, "..", "..", "public", "css", "imis-exam-script-report.css");
let cachedCss = null;

function loadCss() {
  if (cachedCss) return cachedCss;
  try {
    cachedCss = fs.readFileSync(CSS_PATH, "utf8");
  } catch (_) {
    cachedCss = "";
  }
  return cachedCss;
}

function esc(t) {
  return String(t ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatIdField(val) {
  const v = String(val ?? "").trim();
  return v || ".................................";
}

function assessmentColumns(script) {
  if (Array.isArray(script.assessments) && script.assessments.length) return script.assessments;
  return [
    { key: "a1", label: "1st Assessment" },
    { key: "a2", label: "2nd Assessment" },
    { key: "a3", label: "3rd Assessment" }
  ];
}

function renderSingleCopy(script, copyLabel) {
  const h = script.header || {};
  const l = script.learner || {};
  const inst = script.institution || {};
  const slots = assessmentColumns(script);
  const rows = script.learningAreas || [];

  const assessHeads = slots.map((s) => `<th colspan="3">${esc(s.label)}</th>`).join("");
  const assessSub = slots.map(() => "<th>Score</th><th>PTS</th><th>Comments</th>").join("");

  const bodyRows = rows.map((row) => {
    const byKey = {};
    (row.assessments || []).forEach((a) => { byKey[a.key] = a; });
    const cells = slots.map((s) => {
      const hit = byKey[s.key] || {};
      const score = hit.score !== "" && hit.score != null ? hit.score : "—";
      const pts = hit.points !== "" && hit.points != null ? hit.points : "—";
      return `<td class="scr-score">${esc(score)}</td><td class="scr-score">${esc(pts)}</td><td class="scr-comment">${esc(hit.comment || "—")}</td>`;
    }).join("");
    return `<tr><td class="scr-la">${esc(row.learning_area)}</td>${cells}</tr>`;
  }).join("");

  const rubric = (script.rubricKey || []).map((r) =>
    `<div class="scr-rubric-item"><strong>${r.score}</strong> — ${esc(r.code)} — ${esc(r.label)}</div>`
  ).join("");

  const band8 = script.band8Key || [];
  const band8Html = band8.length
    ? band8.map((b) => `<span class="scr-band8"><strong>${esc(b.code)}</strong> ${esc(b.range)}</span>`).join("")
    : "";

  const avgCells = slots.map((s, i) => {
    if (i === 0) {
      return `<td colspan="3"><strong>${esc(script.averageScore ?? "—")}</strong>${script.averageBand ? ` (${esc(script.averageBand)})` : ""}</td>`;
    }
    return `<td colspan="3">—</td>`;
  }).join("");

  const assessmentNo = formatIdField(l.assessment_no ?? l.assessment_number);
  const upiNo = formatIdField(l.upi ?? l.upi_number);
  const linNo = formatIdField(l.lsin ?? l.lin);

  return `
<div class="scr-page" data-copy="${esc(copyLabel)}">
  <div class="scr-copy-label">${esc(copyLabel)}</div>
  <div class="scr-ministry">${esc(h.ministry || "MINISTRY OF EDUCATION")}</div>
  <div class="scr-dept">${esc(h.department || "STATE DEPARTMENT FOR BASIC EDUCATION")}</div>
  <div class="scr-title">${esc(h.title || "SCHOOL TERM SUMMATIVE REPORT")}</div>
  <div class="scr-school-block">
    <div class="scr-field"><span>Name of the learner:</span> <strong>${esc(l.name)}</strong></div>
    <div class="scr-field"><span>Name of the school:</span> <strong>${esc(l.school || inst.name)}</strong></div>
    <div class="scr-field scr-field-inline">
      <span>Grade:</span> <strong>${esc(l.grade)}</strong>
      <span>Term:</span> <strong>${esc(l.term)}</strong>
      <span>Academic Year:</span> <strong>${esc(l.year)}</strong>
      <span>Stream:</span> <strong>${esc(l.stream || "—")}</strong>
    </div>
    <div class="scr-field scr-id-row">
      <span>Assessment No</span> <strong>${esc(assessmentNo)}</strong>
      <span class="scr-id-gap">UPI No</span> <strong>${esc(upiNo)}</strong>
      <span class="scr-id-gap">Learners Identification No (LIN)</span> <strong>${esc(linNo)}</strong>
    </div>
    <div class="scr-field"><span>Facilitator's name:</span> <strong>${esc(l.facilitator || "Class Teacher")}</strong></div>
    <div class="scr-field scr-batch"><span>Batch No:</span> <strong>${esc(script.batch_number || script.exam?.batch_number || "—")}</strong> <span class="scr-id-gap">Date:</span> <strong>${esc(script.print_date || "—")}</strong> <span class="scr-id-gap">Time:</span> <strong>${esc(script.print_time || "—")}</strong></div>
  </div>
  <div class="scr-main-grid">
    <div class="scr-table-wrap">
      <table class="scr-table">
        <thead>
          <tr><th rowspan="2" class="scr-la-head">LEARNING AREAS</th>${assessHeads}</tr>
          <tr class="scr-sub">${assessSub}</tr>
        </thead>
        <tbody>${bodyRows}
          <tr class="scr-avg"><td class="scr-la"><strong>Average Score</strong></td>${avgCells}</tr>
        </tbody>
      </table>
    </div>
    <div class="scr-rubric-box">
      <div class="scr-rubric-title">Rubrics Key</div>
      ${rubric}
      ${band8Html ? `<div class="scr-rubric-title scr-rubric-title--8">Grade 9 Eight-Level Bands</div><div class="scr-band8-wrap">${band8Html}</div>` : ""}
    </div>
  </div>
  <div class="scr-comments">
    <div class="scr-comment-block"><div class="scr-comment-label">Facilitator's Comments:</div><div class="scr-comment-lines"></div><div class="scr-comment-lines"></div>
      <div class="scr-sig-row"><span>Signature: ____________________</span><span>Date: ____________________</span></div></div>
    <div class="scr-comment-block"><div class="scr-comment-label">HOI Comments:</div><div class="scr-comment-lines"></div><div class="scr-comment-lines"></div>
      <div class="scr-sig-row"><span>Signature: ____________________</span><span>Date: ____________________</span></div></div>
    <div class="scr-comment-block"><div class="scr-comment-label">Parent/Guardian's Signature:</div><div class="scr-sig-row"><span>Signature: ____________________</span><span>Date: ____________________</span></div></div>
    <div class="scr-term-dates"><span>Term ends on: ____________________</span><span>Next term begins on: ____________________</span></div>
    <div class="scr-stamp">SCHOOL STAMP</div>
  </div>
  ${inst.motto ? `<div class="scr-motto">"${esc(inst.motto)}" · ${esc(inst.address || "")}</div>` : ""}
</div>`;
}

const PRINT_HEAD_CSS = `<style>
@page { size: A4 portrait; margin: 0; }
@media print {
  html, body { margin: 0 !important; padding: 0 !important; }
}
</style>`;

function renderAssessmentReportHtml(script, copyLabel, options = {}) {
  const label = copyLabel || "LEARNER'S COPY";
  const css = options.embedCss ? `<style>${loadCss()}</style>` : `<link rel="stylesheet" href="/css/imis-exam-script-report.css">`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>\u00A0</title>${PRINT_HEAD_CSS}${css}</head><body>
${renderSingleCopy(script, label)}
</body></html>`;
}

module.exports = { renderAssessmentReportHtml, renderSingleCopy, formatIdField };
