const PDFDocument = require("pdfkit");
const ExcelJS = require("exceljs");
const fs = require("fs");
const path = require("path");

const ADMISSION_REGISTER_HEADERS = [
  "NO.",
  "Learner name",
  "UPI / Assessment No.",
  "Birth cert. No.",
  "LIN",
  "ADM No.",
  "Parent/Guardian",
  "Mobile",
  "Residence",
  "Status"
];

function sendSimplePdf(res, title, rows) {
  const doc = new PDFDocument({ margin: 40 });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${title}.pdf"`);
  doc.pipe(res);

  doc.fontSize(16).text(title, { underline: true });
  doc.moveDown();

  rows.forEach((row, index) => {
    doc.fontSize(11).text(`${index + 1}. ${row}`);
  });

  doc.end();
}

async function sendSimpleExcel(res, sheetName, headers, dataRows) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.addRow(headers);
  dataRows.forEach((row) => sheet.addRow(row));

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader("Content-Disposition", `attachment; filename="${sheetName}.xlsx"`);
  await workbook.xlsx.write(res);
  res.end();
}

function admissionRegisterRowValues(row = {}) {
  return [
    row.no ?? "",
    formatRegisterCell(row.learner_name),
    formatRegisterCell(row.upi),
    formatRegisterCell(row.birth_cert),
    formatRegisterCell(row.lin),
    formatRegisterCell(row.adm_no),
    formatRegisterCell(row.parent),
    formatRegisterCell(row.mobile),
    formatRegisterCell(row.residence),
    formatRegisterCell(row.status)
  ];
}

function formatRegisterCell(value) {
  const text = String(value ?? "").trim();
  if (!text || text === "-") return "—";
  return text;
}

/** PO box lives in postal_address; postal_code is the Kenya town code (e.g. 40100), not a box number. */
function formatInstitutionPoBox(postalAddress = "", _postalCode = "") {
  const addr = String(postalAddress || "").trim();
  if (!addr) return "";
  const poMatch = addr.match(/PO\s*BOX\s*#?\s*(\d+)/i);
  if (poMatch) return `PO BOX ${poMatch[1]}`;
  if (/^PO\s*BOX/i.test(addr)) return addr.toUpperCase();
  const boxDigits = addr.replace(/\D/g, "");
  if (boxDigits && boxDigits.length <= 6) return `PO BOX ${boxDigits}`;
  return "";
}

function resolveLetterheadAbsolutePath(letterheadPath = "", institutionId = 0, explicitOnly = false) {
  const cleaned = String(letterheadPath || "").trim();
  const tryPath = (candidate) => {
    if (!candidate) return null;
    if (/^https?:\/\//i.test(candidate)) return null;
    const normalized = candidate.replace(/\\/g, "/");
    let absolutePath = null;
    if (normalized.startsWith("/uploads/")) {
      absolutePath = path.join(process.cwd(), "uploads", normalized.replace(/^\/uploads\//, ""));
    } else if (normalized.startsWith("uploads/")) {
      absolutePath = path.join(process.cwd(), normalized);
    } else if (path.isAbsolute(normalized)) {
      absolutePath = normalized;
    } else if (normalized.startsWith("/")) {
      absolutePath = path.join(process.cwd(), "public", normalized.replace(/^\//, ""));
    }
    if (!absolutePath || !fs.existsSync(absolutePath)) return null;
    if (/\.(png|jpe?g|webp|gif)$/i.test(absolutePath)) return absolutePath;
    return null;
  };
  const direct = tryPath(cleaned);
  if (direct) return direct;
  if (explicitOnly) return null;
  const searchRoots = [
    path.join(process.cwd(), "uploads", "institution-templates", String(institutionId || "")),
    path.join(process.cwd(), "uploads"),
    path.join(process.cwd(), "public", "assets")
  ];
  const hints = ["letterhead", "crest", "logo", "emblem", "shield"];
  for (const root of searchRoots) {
    if (!fs.existsSync(root)) continue;
    let files = [];
    try {
      files = fs.readdirSync(root, { withFileTypes: true });
    } catch (_) {
      continue;
    }
    for (const entry of files) {
      const name = entry.name || "";
      const lower = name.toLowerCase();
      if (!/\.(png|jpe?g|webp|gif)$/i.test(lower)) continue;
      if (hints.some((h) => lower.includes(h))) {
        const hit = tryPath(path.join(root, name));
        if (hit) return hit;
      }
    }
  }
  return null;
}

const {
  formatEatPrintTimestamp,
  formatEatPrintDate,
  formatEatPrintTime
} = require("../utils/kenyaTime");

function formatPrintTimestamp(date = new Date()) {
  return formatEatPrintTimestamp(date);
}

function resolveMeritLogoPath(headerMeta = {}) {
  const primary = headerMeta?.letterhead_file_path
    ? resolveLetterheadAbsolutePath(headerMeta.letterhead_file_path, headerMeta.institution_id || 0, false)
    : null;
  if (primary) return primary;
  const code = String(headerMeta.institution_code || "").trim();
  const name = String(headerMeta.institution_name || "").toLowerCase();
  if (code === "042/CS/001" || /joel\s*omino/.test(name)) {
    const joel = path.join(process.cwd(), "public", "images", "joel-omino-logo.png");
    if (fs.existsSync(joel)) return joel;
  }
  if (code === "043/CS/001" || /wanyama/.test(name)) {
    const wan = path.join(process.cwd(), "public", "images", "wanyama-school-logo.png");
    if (fs.existsSync(wan)) return wan;
  }
  return null;
}

/** Subtle microprint — degrades on photocopy; does not rotate or cover table content. */
function drawPhotocopySecurityLayer(doc) {
  try {
    const savedX = doc.x;
    const savedY = doc.y;
    doc.save();
    doc.opacity(0.035);
    doc.font("Helvetica").fontSize(5).fillColor("#64748b");
    const left = doc.page.margins.left;
    const right = doc.page.width - doc.page.margins.right;
    const top = doc.page.margins.top;
    const bottom = doc.page.height - doc.page.margins.bottom;
    for (let yy = top; yy < bottom; yy += 24) {
      for (let x = left; x < right; x += 72) {
        doc.text("IMIS ORIGINAL", x, yy, { lineBreak: false, width: 68, align: "center" });
      }
    }
    doc.opacity(1);
    doc.restore();
    doc.x = savedX;
    doc.y = savedY;
  } catch (_) {
    /* optional */
  }
}

const ADMISSION_REGISTER_FOOTER_RESERVE = 58;

function drawPrintTimestampFooter(doc, printMeta = {}, startX, pageWidth) {
  const printedAt = String(printMeta.printed_at || printMeta.printedAt || formatPrintTimestamp()).trim();
  const footerY = doc.page.height - doc.page.margins.bottom - 14;
  const savedX = doc.x;
  const savedY = doc.y;
  doc.font("Courier").fontSize(7).fillColor("#334155");
  doc.text(`Printed: ${printedAt}`, startX, footerY - 8, { width: pageWidth, align: "right", lineBreak: false });
  doc.font("Courier").fontSize(6).fillColor("#64748b");
  doc.text("Official IMIS document — reproduction indicates COPY", startX, footerY, {
    width: pageWidth,
    align: "right",
    lineBreak: false
  });
  doc.x = savedX;
  doc.y = savedY;
}

/** Legacy audit footer — signature lines use printed-by (avoid when signatoryFooter is set). */
function drawPrintAuditFooter(doc, printMeta = {}, startX, pageWidth, options = {}) {
  if (options.timestampOnly) {
    drawPrintTimestampFooter(doc, printMeta, startX, pageWidth);
    return;
  }
  const printedBy = String(printMeta.printed_by || printMeta.printedBy || "System User").trim();
  const printedTitle = String(printMeta.printed_by_title || printMeta.printedByTitle || "").trim();
  const printedRole = String(printMeta.printed_by_role || printMeta.printedByRole || "").trim();
  const printedAt = String(printMeta.printed_at || printMeta.printedAt || formatPrintTimestamp()).trim();
  const footerY = doc.page.height - doc.page.margins.bottom - 52;
  const savedX = doc.x;
  const savedY = doc.y;
  doc.font("Helvetica-Bold").fontSize(8).fillColor("#0f172a");
  doc.text("___________________________", startX, footerY, { width: pageWidth * 0.42, lineBreak: false });
  doc.text("___________________________", startX + pageWidth * 0.55, footerY, { width: pageWidth * 0.42, lineBreak: false, align: "right" });
  doc.font("Helvetica").fontSize(8).fillColor("#334155");
  doc.text(printedBy, startX, footerY + 12, { width: pageWidth * 0.42 });
  doc.text("Institution Stamp", startX + pageWidth * 0.55, footerY + 12, { width: pageWidth * 0.42, align: "right" });
  const subtitle = [printedTitle, printedRole].filter(Boolean).join(" · ");
  if (subtitle) {
    doc.font("Helvetica").fontSize(7).fillColor("#64748b");
    doc.text(subtitle, startX, footerY + 24, { width: pageWidth * 0.55 });
  }
  doc.font("Courier").fontSize(7).fillColor("#334155");
  doc.text(`Printed: ${printedAt}`, startX, footerY + 36, { width: pageWidth, align: "right", lineBreak: false });
  doc.font("Courier").fontSize(6).fillColor("#64748b");
  doc.text("Official IMIS document — reproduction indicates COPY", startX, footerY + 44, {
    width: pageWidth,
    align: "right",
    lineBreak: false
  });
  doc.x = savedX;
  doc.y = savedY;
}

function drawSignatoryFooter(doc, signatory = {}, startX, pageWidth) {
  const layout = String(signatory.layout || "hoi-stamp").toLowerCase();
  const footerY = doc.page.height - doc.page.margins.bottom - 52;
  const third = pageWidth / 3;
  const savedX = doc.x;
  const savedY = doc.y;

  const drawSigBlock = (x, w, name, role, align = "center") => {
    doc.font("Helvetica").fontSize(9).fillColor("#0f172a");
    doc.text("___________________________", x, footerY, { width: w, align });
    doc.font("Helvetica-Bold").fontSize(9).text(String(name || ""), x, footerY + 14, { width: w, align });
    doc.font("Helvetica").fontSize(8).fillColor("#475569").text(String(role || ""), x, footerY + 26, { width: w, align });
  };

  const drawStampBlock = (x, w) => {
    doc.font("Helvetica").fontSize(9).fillColor("#0f172a");
    doc.text("___________________________", x, footerY, { width: w, align: "center" });
    doc.font("Helvetica").fontSize(8).fillColor("#475569").text(String(signatory.rightLabel || "Institution Stamp"), x, footerY + 20, { width: w, align: "center" });
  };

  if (layout === "triple") {
    drawSigBlock(startX, third - 10, signatory.leftName, signatory.leftRole);
    drawSigBlock(startX + third + 5, third - 10, signatory.centerName, signatory.centerRole);
    drawStampBlock(startX + third * 2 + 10, third - 10);
  } else if (layout === "class-register") {
    drawSigBlock(startX, third - 8, signatory.leftName, signatory.leftRole);
    drawSigBlock(startX + third + 4, third - 8, signatory.centerName, signatory.centerRole);
    drawStampBlock(startX + third * 2 + 8, third - 8);
  } else if (layout === "center-stamp") {
    const blockW = pageWidth * 0.42;
    const centerX = startX + (pageWidth - blockW) / 2 - 24;
    drawSigBlock(centerX, blockW, signatory.centerName || signatory.leftName, signatory.centerRole || signatory.leftRole);
    drawStampBlock(startX + pageWidth - third + 6, third - 10);
  } else {
    const half = pageWidth / 2 - 8;
    drawSigBlock(startX, half, signatory.leftName, signatory.leftRole);
    drawStampBlock(startX + half + 16, half);
  }

  doc.x = savedX;
  doc.y = savedY;
}

function attachPageWatermark(doc, logoPath) {
  if (!logoPath) return;
  const paint = () => drawAdmissionRegisterWatermark(doc, logoPath);
  paint();
  doc.on("pageAdded", paint);
}

function embedImageDataUrl(doc, dataUrl, x, y, size) {
  if (!dataUrl || !String(dataUrl).startsWith("data:image")) return false;
  try {
    const b64 = String(dataUrl).split(",")[1];
    if (!b64) return false;
    doc.image(Buffer.from(b64, "base64"), x, y, { width: size, height: size });
    return true;
  } catch (_) {
    return false;
  }
}

function drawAdmissionRegisterWatermark(doc, logoPath) {
  if (!logoPath) return;
  try {
    doc.save();
    doc.opacity(0.07);
    const pageW = doc.page.width;
    const pageH = doc.page.height;
    const w = Math.min(pageW * 0.42, 280);
    const h = w * 0.85;
    doc.image(logoPath, (pageW - w) / 2, (pageH - h) / 2 - 20, { fit: [w, h], align: "center", valign: "center" });
    doc.opacity(1);
    doc.restore();
  } catch (_) {
    /* optional watermark */
  }
}

function drawMeritLetterheadHeader(doc, headerMeta, startX, pageWidth) {
  const topY = doc.page.margins.top;
  const headerH = 92;
  const sideW = 68;
  const qrSize = 52;
  const centerX = startX + sideW + 4;
  const centerW = Math.max(pageWidth - sideW * 2 - 8, 180);
  const qrX = startX + pageWidth - sideW + 2;

  doc.save();
  doc.rect(startX, topY, pageWidth, headerH).fill("#0d1b2e");
  doc.restore();

  const logoPath = resolveMeritLogoPath(headerMeta);
  if (logoPath) {
    try {
      doc.save();
      doc.rect(startX + 2, topY + 8, sideW - 6, sideW - 6).fill("#ffffff");
      doc.restore();
      doc.rect(startX + 2, topY + 8, sideW - 6, sideW - 6).lineWidth(1.5).stroke("#ffa500");
      doc.image(logoPath, startX + 5, topY + 11, { fit: [sideW - 12, sideW - 12], align: "center", valign: "center" });
    } catch (_) { /* optional logo */ }
  }

  const printDate = formatEatPrintDate(new Date());
  const printTime = formatEatPrintTime(new Date());

  if (headerMeta?.qr_data_url) {
    embedImageDataUrl(doc, headerMeta.qr_data_url, qrX, topY + 8, qrSize);
    doc.font("Helvetica-Bold").fontSize(5).fillColor("#ffa500");
    doc.text("OFFICIAL VERIFICATION", qrX, topY + qrSize + 10, { width: sideW, align: "center", lineBreak: false });
    if (headerMeta.serial_no) {
      doc.font("Helvetica").fontSize(4.5).fillColor("#aac");
      doc.text(String(headerMeta.serial_no), qrX, topY + qrSize + 16, { width: sideW, align: "center", lineBreak: false });
    }
    doc.font("Helvetica").fontSize(4.5).fillColor("#aac");
    doc.text("Scan to Verify — Original", qrX, topY + qrSize + 22, { width: sideW, align: "center", lineBreak: false });
  }

  let y = topY + 10;
  const instName = String(headerMeta.institution_name || "").trim().toUpperCase();
  const motto = String(headerMeta.institution_motto || headerMeta.motto || "").trim();
  const docTitle = String(headerMeta.document_title || "INSTITUTION DOCUMENT").trim().toUpperCase();
  const contacts = [
    headerMeta.po_box || headerMeta.postal_address || "",
    headerMeta.town || "",
    headerMeta.phone ? `Tel: ${headerMeta.phone}` : "",
    headerMeta.email ? `Email: ${headerMeta.email}` : "",
    headerMeta.institution_code ? `IMIS: ${headerMeta.institution_code}` : ""
  ].filter(Boolean).join("  ");

  if (instName) {
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#ffa500").text(instName, centerX, y, { width: centerW, align: "center", lineBreak: false });
    y += 16;
  }
  if (motto) {
    doc.font("Helvetica-Oblique").fontSize(7).fillColor("#aac").text(`"${motto}"`, centerX, y, { width: centerW, align: "center", lineBreak: false });
    y += 10;
  }
  if (contacts) {
    doc.font("Helvetica").fontSize(6.5).fillColor("#ccc").text(contacts, centerX, y, { width: centerW, align: "center", lineBreak: false });
    y += 10;
  }
  doc.font("Helvetica").fontSize(6.5).fillColor("#aac");
  doc.text(`Date: ${printDate}    Time: ${printTime}`, centerX, y, { width: centerW, align: "center", lineBreak: false });
  y += 10;
  if (docTitle) {
    const titleBoxY = y + 2;
    const boxX = centerX + centerW * 0.05;
    const boxW = centerW * 0.9;
    doc.save();
    doc.fillColor("#ffa500", 0.12);
    doc.rect(boxX, titleBoxY, boxW, 16).fill();
    doc.restore();
    doc.rect(boxX, titleBoxY, boxW, 16).lineWidth(0.8).stroke("#ffa500");
    doc.font("Helvetica-Bold").fontSize(9).fillColor("#ffa500").text(docTitle, centerX, titleBoxY + 4, { width: centerW, align: "center", lineBreak: false });
    y = titleBoxY + 18;
  }

  const headerBottom = Math.max(y + 4, topY + headerH);
  doc.save();
  doc.moveTo(startX, headerBottom).lineTo(startX + pageWidth, headerBottom).lineWidth(2).stroke("#ffa500");
  doc.restore();

  return { y: headerBottom + 6, logoPath };
}

function drawAdmissionRegisterHeader(doc, headerMeta, startX, pageWidth) {
  return drawMeritLetterheadHeader(doc, headerMeta, startX, pageWidth);
}

function sendAdmissionRegisterPdf(res, title, sections = [], headerMeta = null, printMeta = null, options = {}) {
  const fileBase = String(
    options.fileBaseName || title || "learners-master-register"
  ).replace(/[^\w.-]+/g, "-");
  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 20,
    info: {
      Title: String(headerMeta?.document_title || title || "Institution Register"),
      Author: "IMIS",
      Subject: "Official institution register export",
      Creator: "IMIS Platform",
      Producer: "IMIS PDF Engine",
      CreationDate: new Date()
    }
  });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${fileBase}.pdf"`);
  doc.pipe(res);

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const colFracs = [0.04, 0.14, 0.12, 0.1, 0.09, 0.07, 0.14, 0.08, 0.12, 0.1];
  const colWidths = [];
  let colUsed = 0;
  for (let i = 0; i < colFracs.length - 1; i += 1) {
    colWidths.push(Math.floor(colFracs[i] * pageWidth));
    colUsed += colWidths[i];
  }
  colWidths.push(pageWidth - colUsed);
  const startX = doc.page.margins.left;
  let y = doc.page.margins.top;
  const auditMeta = printMeta || {};
  const showAuditFooter = options.showAuditFooter !== false;
  let watermarkPath = null;

  const paintPageSecurity = () => {
    if (watermarkPath) drawAdmissionRegisterWatermark(doc, watermarkPath);
    if (showAuditFooter) {
      drawPrintAuditFooter(doc, auditMeta, startX, pageWidth);
    }
  };

  if (headerMeta) {
    const headerLayout = drawAdmissionRegisterHeader(doc, headerMeta, startX, pageWidth);
    y = headerLayout.y;
    watermarkPath = headerLayout.logoPath || null;
    if (watermarkPath) attachPageWatermark(doc, watermarkPath);
    paintPageSecurity();
    doc.x = startX;
    doc.y = y;
  } else {
    const titleSize = String(title || "").length > 72 ? 8.5 : 10;
    doc.font("Helvetica-Bold").fontSize(titleSize).text(String(title || "LEARNERS MASTER REGISTER"), startX, y, {
      width: pageWidth,
      align: "center",
      lineBreak: false
    });
    y += titleSize > 9 ? 20 : 16;
  }

  const drawHeader = () => {
    let x = startX;
    doc.font("Helvetica-Bold").fontSize(7);
    ADMISSION_REGISTER_HEADERS.forEach((label, i) => {
      doc.save();
      doc.rect(x, y, colWidths[i], 15).fill("#b3d9f2");
      doc.fillColor("#0f172a").text(label, x + 2, y + 4, { width: colWidths[i] - 4, lineBreak: false });
      doc.restore();
      doc.rect(x, y, colWidths[i], 15).stroke("#64748b");
      x += colWidths[i];
    });
    y += 15;
  };

  const bottomLimit = () =>
    doc.page.height - doc.page.margins.bottom - ADMISSION_REGISTER_FOOTER_RESERVE;

  const ensureSpace = (need) => {
    if (y + need <= bottomLimit()) return;
    doc.addPage({ size: "A4", layout: "landscape", margin: 20 });
    y = doc.page.margins.top;
    doc.x = startX;
    doc.y = y;
    paintPageSecurity();
    doc.x = startX;
    doc.y = y;
    drawHeader();
  };

  drawHeader();

  sections.forEach((section) => {
    const sectionRows = section.rows || [];
    ensureSpace(28);
    doc.font("Helvetica-Bold").fontSize(9).fillColor("#cc0000").text(String(section.label || ""), startX, y + 1, {
      width: pageWidth,
      lineBreak: false
    });
    y += 13;
    doc.fillColor("#0f172a");

    sectionRows.forEach((row, rowIdx) => {
      const remaining = sectionRows.length - rowIdx;
      if (remaining > 1 && y + 24 > bottomLimit()) {
        ensureSpace(12);
      } else {
        ensureSpace(12);
      }
      let x = startX;
      doc.font("Helvetica").fontSize(6.5);
      admissionRegisterRowValues(row).forEach((value, i) => {
        doc.rect(x, y, colWidths[i], 12).stroke("#64748b");
        doc.text(String(value ?? "—"), x + 2, y + 2, {
          width: colWidths[i] - 4,
          height: 10,
          ellipsis: true,
          lineBreak: false
        });
        x += colWidths[i];
      });
      y += 12;
      doc.x = startX;
      doc.y = y;
    });

    ensureSpace(14);
    doc.font("Helvetica-Bold").fontSize(7).fillColor("#0f172a").text(`Total learners: ${section.total || 0}`, startX, y + 1, {
      lineBreak: false
    });
    y += 14;
    doc.x = startX;
    doc.y = y;
  });

  doc.end();
}

function sendInstitutionBioDataPdf(res, options = {}) {
  const {
    title = "institution-register",
    headerMeta = null,
    printMeta = null,
    headers = [],
    rows = []
  } = options;
  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 20,
    info: {
      Title: String(headerMeta?.document_title || title),
      Author: "IMIS",
      Subject: "Official institution bio-data register",
      Creator: "IMIS Platform",
      Producer: "IMIS PDF Engine"
    }
  });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${String(title).replace(/[^\w.-]+/g, "-")}.pdf"`
  );
  doc.pipe(res);

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const startX = doc.page.margins.left;
  let y = doc.page.margins.top;
  const auditMeta = printMeta || {};
  const cols = headers.length ? headers : ["Field", "Value"];
  const colWidth = Math.floor(pageWidth / cols.length);
  let watermarkPath = null;

  const paintPageSecurity = () => {
    if (watermarkPath) drawAdmissionRegisterWatermark(doc, watermarkPath);
    drawPrintAuditFooter(doc, auditMeta, startX, pageWidth);
  };

  if (headerMeta?.institution_name) {
    const headerLayout = drawAdmissionRegisterHeader(doc, headerMeta, startX, pageWidth);
    y = headerLayout.y;
    watermarkPath = headerLayout.logoPath || null;
    if (watermarkPath) attachPageWatermark(doc, watermarkPath);
    paintPageSecurity();
    doc.x = startX;
    doc.y = y;
  }

  const drawTableHeader = () => {
    let x = startX;
    doc.font("Helvetica-Bold").fontSize(7);
    cols.forEach((label) => {
      doc.save();
      doc.rect(x, y, colWidth, 14).fill("#b3d9f2");
      doc.fillColor("#0f172a").text(String(label), x + 2, y + 3, { width: colWidth - 4, lineBreak: false });
      doc.restore();
      doc.rect(x, y, colWidth, 14).stroke("#64748b");
      x += colWidth;
    });
    y += 14;
  };

  const ensureSpace = (need) => {
    if (y + need <= doc.page.height - doc.page.margins.bottom - 18) return;
    doc.addPage({ size: "A4", layout: "landscape", margin: 20 });
    y = doc.page.margins.top;
    doc.x = startX;
    doc.y = y;
    paintPageSecurity();
    doc.x = startX;
    doc.y = y;
    drawTableHeader();
  };

  drawTableHeader();
  rows.forEach((row) => {
    ensureSpace(14);
    let x = startX;
    doc.font("Helvetica").fontSize(6.5);
    cols.forEach((key) => {
      doc.rect(x, y, colWidth, 12).stroke("#cbd5e1");
      doc.text(String(row[key] ?? ""), x + 2, y + 2, { width: colWidth - 4, height: 10, ellipsis: true });
      x += colWidth;
    });
    y += 12;
  });
  doc.end();
}

function sendLeaveApplicationPdf(res, application = {}, headerMeta = null, printMeta = null) {
  const rows = [
    { Field: "Applicant", Value: application.applicant_name || "" },
    { Field: "TSC / ID", Value: application.tsc_number || application.id_number || "" },
    { Field: "Leave Type", Value: application.leave_type || "" },
    { Field: "Start Date", Value: application.start_date || "" },
    { Field: "End Date", Value: application.end_date || "" },
    { Field: "Days Requested", Value: application.days_requested || "" },
    { Field: "Return Date", Value: application.return_date || "" },
    { Field: "Lessons to Cover", Value: application.lessons_summary || "" },
    { Field: "Reason", Value: application.reason || "" }
  ];
  const meta = headerMeta ? { ...headerMeta, document_title: "LEAVE APPLICATION FORM" } : null;
  return sendInstitutionBioDataPdf(res, {
    title: "leave-application",
    headerMeta: meta,
    printMeta,
    headers: ["Field", "Value"],
    rows
  });
}

async function sendAdmissionRegisterExcel(res, sheetName, sections = []) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName.substring(0, 31));
  const headerRow = sheet.addRow(ADMISSION_REGISTER_HEADERS);
  headerRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB3D9F2" } };
    cell.font = { bold: true, size: 10 };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" }
    };
  });

  sections.forEach((section) => {
    const groupRow = sheet.addRow([String(section.label || "")]);
    sheet.mergeCells(groupRow.number, 1, groupRow.number, ADMISSION_REGISTER_HEADERS.length);
    const groupCell = groupRow.getCell(1);
    groupCell.font = { bold: true, color: { argb: "FFCC0000" }, size: 11 };
    groupCell.alignment = { horizontal: "left" };

    (section.rows || []).forEach((row) => {
      const dataRow = sheet.addRow(admissionRegisterRowValues(row));
      dataRow.eachCell((cell) => {
        cell.border = {
          top: { style: "thin" },
          left: { style: "thin" },
          bottom: { style: "thin" },
          right: { style: "thin" }
        };
        cell.font = { size: 10 };
      });
    });

    const totalRow = sheet.addRow([`Total learners: ${section.total || 0}`]);
    sheet.mergeCells(totalRow.number, 1, totalRow.number, ADMISSION_REGISTER_HEADERS.length);
    totalRow.getCell(1).font = { bold: true, size: 10 };
    sheet.addRow([]);
  });

  ADMISSION_REGISTER_HEADERS.forEach((_, idx) => {
    sheet.getColumn(idx + 1).width = idx === 1 || idx === 6 ? 24 : idx === 2 ? 20 : 14;
  });

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader("Content-Disposition", `attachment; filename="${sheetName}.xlsx"`);
  await workbook.xlsx.write(res);
  res.end();
}

function sendLetterheadDocumentPdf(res, options = {}) {
  const fileBase = String(options.fileBaseName || "document").replace(/[^\w.-]+/g, "-");
  const inline = Boolean(options.inline);
  const headerMeta = options.headerMeta || null;
  const printMeta = options.printMeta || null;
  const sections = Array.isArray(options.sections) ? options.sections : [];
  const lines = Array.isArray(options.lines) ? options.lines : [];
  const layout = options.layout === "landscape" ? "landscape" : "portrait";

  const doc = new PDFDocument({
    size: "A4",
    layout,
    margin: 40,
    info: {
      Title: String(headerMeta?.document_title || fileBase),
      Author: "IMIS",
      Creator: "IMIS Platform",
      Producer: "IMIS PDF Engine",
      CreationDate: new Date()
    }
  });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `${inline ? "inline" : "attachment"}; filename="${fileBase}.pdf"`
  );
  doc.pipe(res);

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const startX = doc.page.margins.left;
  let y = doc.page.margins.top;
  const auditMeta = printMeta || {};
  const showAuditFooter = options.showAuditFooter !== false;
  let watermarkPath = null;

  const paintPageSecurity = () => {
    if (watermarkPath) drawAdmissionRegisterWatermark(doc, watermarkPath);
    if (showAuditFooter && printMeta) drawPrintTimestampFooter(doc, auditMeta, startX, pageWidth);
  };

  if (headerMeta) {
    const headerLayout = drawAdmissionRegisterHeader(doc, headerMeta, startX, pageWidth);
    y = headerLayout.y;
    watermarkPath = headerLayout.logoPath || null;
    if (watermarkPath) attachPageWatermark(doc, watermarkPath);
  } else if (options.title) {
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#0f172a").text(String(options.title), startX, y, {
      width: pageWidth,
      align: "center"
    });
    y += 22;
  }

  const bottomLimit = () => doc.page.height - doc.page.margins.bottom - (printMeta ? 58 : 36);

  const ensureSpace = (need) => {
    if (y + need <= bottomLimit()) return;
    doc.addPage({ size: "A4", layout, margin: 40 });
    y = doc.page.margins.top;
    doc.x = startX;
    doc.y = y;
  };

  const drawTable = (headers, rows) => {
    if (!headers.length) return;
    const colW = pageWidth / headers.length;
    ensureSpace(20);
    let x = startX;
    headers.forEach((label) => {
      doc.save();
      doc.rect(x, y, colW, 14).fill("#0d1b2e");
      doc.fillColor("#ffa500").font("Helvetica-Bold").fontSize(8).text(String(label), x + 2, y + 3, {
        width: colW - 4,
        lineBreak: false
      });
      doc.restore();
      doc.rect(x, y, colW, 14).stroke("#ffa500");
      x += colW;
    });
    y += 14;
    doc.font("Helvetica").fontSize(8).fillColor("#0f172a");
    rows.forEach((row) => {
      const cells = headers.map((_, i) => String(Array.isArray(row) ? (row[i] ?? "") : ""));
      const rowH = Math.max(
        14,
        ...cells.map((cell) => doc.heightOfString(cell, { width: colW - 4, align: "left" }) + 6)
      );
      ensureSpace(rowH + 2);
      x = startX;
      cells.forEach((cell) => {
        doc.rect(x, y, colW, rowH).stroke("#cbd5e1");
        doc.text(cell, x + 2, y + 3, { width: colW - 4, align: "left" });
        x += colW;
      });
      y += rowH;
    });
    y += 8;
  };

  sections.forEach((section) => {
    if (section.signatoryFooter) return;
    ensureSpace(24);
    if (section.title) {
      doc.font("Helvetica-Bold").fontSize(11).fillColor("#b45309").text(String(section.title), startX, y, {
        width: pageWidth
      });
      y += 16;
      doc.fillColor("#0f172a");
    }
    if (section.subtitle) {
      doc.font("Helvetica").fontSize(8).fillColor("#475569").text(String(section.subtitle), startX, y, {
        width: pageWidth
      });
      y += 12;
      doc.fillColor("#0f172a");
    }
    if (Array.isArray(section.headers) && section.headers.length) {
      drawTable(section.headers, section.rows || []);
    } else if (Array.isArray(section.lines)) {
      section.lines.forEach((line) => {
        ensureSpace(14);
        doc.font("Helvetica").fontSize(9).text(String(line), startX, y, { width: pageWidth });
        y += 12;
      });
    }
  });

  if (!sections.length && lines.length) {
    lines.forEach((line) => {
      ensureSpace(14);
      doc.font("Helvetica").fontSize(9).fillColor("#0f172a").text(String(line), startX, y, { width: pageWidth });
      y += 12;
    });
  }

  const signatory = [...sections].reverse().find((s) => s?.signatoryFooter)?.signatoryFooter
    || options.signatoryFooter;
  if (signatory) {
    if (printMeta) drawPrintTimestampFooter(doc, printMeta, startX, pageWidth);
    drawSignatoryFooter(doc, signatory, startX, pageWidth);
  } else if (printMeta) {
    drawPrintAuditFooter(doc, printMeta, startX, pageWidth);
  }

  doc.end();
}

module.exports = {
  sendSimplePdf,
  sendLetterheadDocumentPdf,
  sendSimpleExcel,
  sendAdmissionRegisterPdf,
  sendInstitutionBioDataPdf,
  sendLeaveApplicationPdf,
  sendAdmissionRegisterExcel,
  ADMISSION_REGISTER_HEADERS,
  formatPrintTimestamp,
  formatInstitutionPoBox,
  formatRegisterCell,
  resolveLetterheadAbsolutePath
};
