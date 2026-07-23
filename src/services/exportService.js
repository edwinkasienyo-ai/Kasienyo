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

const ADMISSION_REGISTER_FOOTER_RESERVE = 24;

function drawPrintAuditFooter(doc, printMeta = {}, startX, pageWidth) {
  const printedBy = String(printMeta.printed_by || printMeta.printedBy || "System User").trim();
  const printedAt = String(printMeta.printed_at || printMeta.printedAt || formatPrintTimestamp()).trim();
  const footerY = doc.page.height - doc.page.margins.bottom - 16;
  const savedX = doc.x;
  const savedY = doc.y;
  doc.font("Courier").fontSize(7).fillColor("#334155");
  doc.text(`Printed by: ${printedBy} | ${printedAt}`, startX, footerY, {
    width: pageWidth,
    align: "right",
    lineBreak: false
  });
  doc.font("Courier").fontSize(6).fillColor("#64748b");
  doc.text("Official IMIS document — reproduction indicates COPY", startX, footerY + 9, {
    width: pageWidth,
    align: "right",
    lineBreak: false
  });
  doc.x = savedX;
  doc.y = savedY;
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

function drawAdmissionRegisterHeader(doc, headerMeta, startX, pageWidth) {
  const topY = doc.page.margins.top;
  const sideW = 72;
  const centerX = startX + sideW;
  const centerW = Math.max(pageWidth - sideW * 2, 200);
  const qrX = startX + pageWidth - sideW + 6;

  const logoPath = headerMeta?.letterhead_file_path
    ? resolveLetterheadAbsolutePath(headerMeta.letterhead_file_path, headerMeta.institution_id || 0, false)
    : null;

  if (logoPath) {
    try {
      const instId = Number(headerMeta?.institution_id || 0);
      const allowedLogo =
        !instId ||
        !String(logoPath).includes("institution-templates") ||
        String(logoPath).includes(`institution-templates${path.sep}${instId}`) ||
        String(logoPath).includes(`institution-templates/${instId}`);
      if (allowedLogo) {
        doc.image(logoPath, startX, topY, { fit: [sideW - 8, 52], align: "center", valign: "top" });
      }
    } catch (_) {
      /* optional */
    }
  }

  const qrSize = 52;
  if (headerMeta?.qr_data_url) {
    embedImageDataUrl(doc, headerMeta.qr_data_url, qrX, topY, qrSize);
    doc.font("Helvetica-Bold").fontSize(5.5).fillColor("#0f172a");
    doc.text("Scan to Verify", qrX, topY + qrSize + 2, { width: sideW - 4, align: "center", lineBreak: false });
    if (headerMeta.serial_no) {
      doc.font("Helvetica").fontSize(5).fillColor("#334155");
      doc.text(String(headerMeta.serial_no), qrX, topY + qrSize + 10, { width: sideW - 4, align: "center", lineBreak: false });
    }
  }

  let y = topY;
  const instName = String(headerMeta.institution_name || "").trim().toUpperCase();
  const poBox = String(headerMeta.po_box || "").trim().toUpperCase();
  const town = String(headerMeta.town || "KISUMU").trim().toUpperCase();
  const docTitle = String(headerMeta.document_title || "LEARNERS MASTER REGISTER").trim().toUpperCase();
  const contacts = [
    poBox,
    town && !poBox.includes(town) ? town : "",
    headerMeta.phone ? `Tel: ${headerMeta.phone}` : "",
    headerMeta.email ? `Email: ${headerMeta.email}` : "",
    headerMeta.institution_code ? `IMIS: ${headerMeta.institution_code}` : ""
  ].filter(Boolean).join(" ");

  if (instName) {
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#b45309").text(instName, centerX, y, { width: centerW, align: "center", lineBreak: false });
    y += 15;
  }
  if (contacts) {
    doc.font("Helvetica").fontSize(7).fillColor("#334155").text(contacts, centerX, y, { width: centerW, align: "center", lineBreak: false });
    y += 11;
  }
  if (docTitle) {
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#0f172a").text(docTitle, centerX, y, { width: centerW, align: "center", lineBreak: false });
    y += 14;
  }

  const metaCellW = 108;
  const metaH = 13;
  const metaLabels = ["ACADEMIC YEAR", "TERM", "TOTAL NO."];
  const metaValues = [
    String(headerMeta.academic_year || "—"),
    String(headerMeta.term || "—"),
    String(headerMeta.total_count ?? 0)
  ];
  const metaStartX = centerX + Math.floor((centerW - metaCellW * 3) / 2);

  doc.font("Helvetica-Bold").fontSize(7).fillColor("#0f172a");
  metaLabels.forEach((label, i) => {
    const x = metaStartX + metaCellW * i;
    doc.rect(x, y, metaCellW, metaH).stroke("#64748b");
    doc.text(label, x, y + 2, { width: metaCellW, align: "center", lineBreak: false });
  });
  y += metaH;
  doc.font("Helvetica").fontSize(7);
  metaValues.forEach((val, i) => {
    const x = metaStartX + metaCellW * i;
    doc.rect(x, y, metaCellW, metaH).stroke("#64748b");
    doc.text(val, x, y + 2, { width: metaCellW, align: "center", lineBreak: false });
  });
  y += metaH + 6;

  const headerBottom = Math.max(y, topY + qrSize + 22);
  doc.save();
  doc.moveTo(startX, headerBottom).lineTo(startX + pageWidth, headerBottom).lineWidth(1.5).stroke("#f59e0b");
  doc.restore();

  return { y: headerBottom + 4, logoPath };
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

  const paintPageSecurity = () => {
    if (showAuditFooter) {
      drawPrintAuditFooter(doc, auditMeta, startX, pageWidth);
    }
  };

  if (headerMeta) {
    const headerLayout = drawAdmissionRegisterHeader(doc, headerMeta, startX, pageWidth);
    y = headerLayout.y;
    if (headerLayout.logoPath) drawAdmissionRegisterWatermark(doc, headerLayout.logoPath);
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

  const paintPageSecurity = () => {
    drawPrintAuditFooter(doc, auditMeta, startX, pageWidth);
  };

  if (headerMeta?.institution_name) {
    const headerLayout = drawAdmissionRegisterHeader(doc, headerMeta, startX, pageWidth);
    y = headerLayout.y;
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

module.exports = {
  sendSimplePdf,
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
