"use strict";

const fs = require("fs");
const { query } = require("../../config/db");

const REPORT_THEME = {
  primaryColor: "#1a2744",
  accentColor: "#C9A227",
  backgroundTint: "#fdfcf7",
  fontFamily: "Helvetica"
};

async function addWatermark(pdfDoc, institutionId) {
  if (!pdfDoc || !institutionId) return;
  let logoPath = null;
  try {
    const rows = await query(
      `SELECT logo_file_path, logo_path FROM institutions WHERE id = ? LIMIT 1`,
      [institutionId]
    );
    const inst = rows[0] || {};
    logoPath = inst.logo_file_path || inst.logo_path || null;
  } catch (_) {
    /* optional */
  }
  if (!logoPath || !fs.existsSync(logoPath)) return;
  try {
    const pageWidth = pdfDoc.page?.width || 595;
    const pageHeight = pdfDoc.page?.height || 842;
    pdfDoc.save();
    pdfDoc.opacity(0.06);
    pdfDoc.image(logoPath, pageWidth / 2 - 150, pageHeight / 2 - 150, { width: 300 });
    pdfDoc.opacity(1);
    pdfDoc.restore();
  } catch (_) {
    /* optional watermark */
  }
}

module.exports = { REPORT_THEME, addWatermark };
