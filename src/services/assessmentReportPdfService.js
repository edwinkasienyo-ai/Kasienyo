"use strict";

const fs = require("fs");
const path = require("path");
const { htmlToPdfBuffer } = require("./htmlToPdfService");
const { renderAssessmentReportHtml } = require("./assessmentReportHtmlRenderer");

async function buildAssessmentPdfBuffer(script, copyLabel) {
  const html = renderAssessmentReportHtml(script, copyLabel, { embedCss: true });
  return htmlToPdfBuffer(html, { landscape: false, printBackground: true });
}

async function sendAssessmentReportPdf(res, script, filename, copyLabel) {
  const pdf = await buildAssessmentPdfBuffer(script, copyLabel);
  const safe = String(filename || "assessment-report").replace(/[^\w.-]+/g, "_").replace(/\.pdf$/i, "");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${safe}.pdf"`);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(pdf);
}

module.exports = { sendAssessmentReportPdf, buildAssessmentPdfBuffer, renderAssessmentReportHtml };
