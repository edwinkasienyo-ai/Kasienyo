"use strict";

const { PLATFORM_COMPANY_NAME } = require("../constants/platformBrand");

const TYPE_LABELS = {
  scheme_of_work: "Scheme of Work",
  lesson_plan: "Lesson Plan",
  lesson_notes: "Teacher Notes",
  record_of_work: "Record of Work",
  exam_paper: "Exam Paper",
  revision_notes: "Revision Notes",
  assessment_tool: "Assessment Tool",
  other: "Professional Document"
};

function typeLabel(resourceType) {
  return TYPE_LABELS[String(resourceType || "").trim()] || "Professional Document";
}

function metaLine(meta = {}) {
  const parts = [
    meta.grade,
    meta.learning_area,
    meta.term || "Term 3",
    meta.academic_year
  ].filter(Boolean);
  return parts.join(" · ");
}

function splitContentBlocks(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
}

/**
 * Renders IMIS-branded document layout (not raw upload appearance).
 * Per-type design skins can plug in here when provided by SSD.
 */
function renderBrandedDocument(doc, meta = {}, rawBody = "") {
  const title = String(meta.title || "THE-IMIS Resource").trim();
  const docType = typeLabel(meta.resource_type);
  const subtitle = metaLine(meta);
  const body = String(rawBody || "").trim() || "Content will appear here when provided.";
  const blocks = splitContentBlocks(body);

  doc.save();
  doc.rect(50, 50, doc.page.width - 100, 52).fill("#fff9e6");
  doc.rect(50, 50, doc.page.width - 100, 4).fill("#C9A227");
  doc.restore();

  doc.fontSize(9).fillColor("#92710d").text("THE-IMIS PUBLIC RESOURCE LIBRARY", 58, 58, { align: "left" });
  doc.fontSize(15).fillColor("#7a5c0a").text(title, 58, 72, { width: doc.page.width - 116, align: "left" });
  doc.fontSize(9).fillColor("#475569").text(docType.toUpperCase(), 58, 92, { align: "left" });
  if (subtitle) {
    doc.fontSize(8).fillColor("#64748b").text(subtitle, 58, 104, { align: "left" });
  }

  let y = 118;
  doc.fontSize(10).fillColor("#0f172a");
  blocks.forEach((block, idx) => {
    if (y > doc.page.height - 90) {
      doc.addPage();
      y = 60;
    }
    if (idx === 0 && blocks.length > 1) {
      doc.fontSize(10).fillColor("#92710d").text("Document Content", 58, y, { underline: true });
      y += 16;
    }
    doc.fontSize(10).fillColor("#0f172a");
    doc.text(block, 58, y, { width: doc.page.width - 116, align: "left", lineGap: 3 });
    y = doc.y + 10;
  });

  const footerY = doc.page.height - 42;
  doc.fontSize(7).fillColor("#64748b").text(
    `${PLATFORM_COMPANY_NAME} · THE-IMIS · Read-only licensed copy · Unauthorized conversion prohibited · Term 3`,
    58,
    footerY,
    { width: doc.page.width - 116, align: "center" }
  );
}

module.exports = {
  renderBrandedDocument,
  typeLabel,
  PLATFORM_COMPANY_NAME
};
