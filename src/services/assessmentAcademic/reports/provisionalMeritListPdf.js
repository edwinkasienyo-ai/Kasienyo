"use strict";

const { sendMeritReportPdf, renderMeritReportHtml } = require("../../meritReportPdfService");

/**
 * Provisional merit list PDF — full 16-section HTML layout (institution merit document).
 * Uses headless HTML→PDF for exact layout; pdfkit remains available as lightweight fallback.
 */
async function sendProvisionalMeritListPdf(res, report, filename, options = {}) {
  const engine = String(options.engine || process.env.PROVISIONAL_MERIT_PDF_ENGINE || "html").toLowerCase();
  const opts = {
    ...options,
    engine,
    forcePdfkit: engine === "pdfkit",
    noPdfkitFallback: engine === "html"
  };
  return sendMeritReportPdf(res, report, filename, opts);
}

function buildProvisionalMeritListHtml(report) {
  return renderMeritReportHtml(report);
}

module.exports = {
  sendProvisionalMeritListPdf,
  buildProvisionalMeritListHtml,
  MERIT_PDF_SECTIONS: [
    "Letterhead & verification QR",
    "Document metadata bar",
    "Exam information",
    "Performance summary KPIs",
    "Full merit list by grade",
    "Grade-by-grade performance summary",
    "Top performers per grade",
    "Institution performance analysis",
    "School-wide band distribution",
    "Gender performance",
    "Grade progression trend",
    "Absentee summary",
    "Learning area teachers register",
    "Mean score per LA per stream",
    "LA means matrix",
    "Signatures & document footer"
  ]
};
