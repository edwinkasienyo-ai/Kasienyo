"use strict";

const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const PDFDocument = require("pdfkit");
const { renderBrandedDocument, PLATFORM_COMPANY_NAME } = require("./resourceDocumentTemplateService");

const DEFAULT_USER_PASSWORD = "Kasienyo@30";

/** Shown on page 1 of every public download and embedded in PDF metadata. */
const LICENSE_NOTICE_TITLE = "THE-IMIS LICENSED DOCUMENT — READ-ONLY COPY";

const LICENSE_NOTICE_BODY = [
  "This document is issued under licence by Barrister Digital Solutions Limited through THE-IMIS.",
  "",
  "UNAUTHORIZED USE IS STRICTLY PROHIBITED.",
  "",
  "You may VIEW and PRINT this copy for your personal institutional use only.",
  "",
  "You may NOT edit, erase, copy, extract, convert (including PDF to Word or Excel), republish, share, upload to AI tools, or redistribute this file in any format.",
  "",
  "Any attempt to modify, convert, extract, or repurpose this content — including through third-party software or artificial intelligence — constitutes an unauthorised act and may result in legal action under applicable copyright and cybercrime laws.",
  "",
  "Edit-authorised master copies are available only through THE-IMIS Service Providers.",
  "Contact: support@theimis.com · 0725757767"
].join("\n");

const UNAUTHORIZED_SHORT = "NOT AUTHORIZED — This THE-IMIS document is read-only. Conversion, editing, extraction, and AI repurposing are prohibited.";

function normalizeTerm3Text(text) {
  return String(text || "")
    .replace(/\bTerm\s*1\b/gi, "Term 3")
    .replace(/\bTerm\s*2\b/gi, "Term 3");
}

function buildDisplayTitle(meta = {}) {
  const raw = meta.title || meta.file_name || "THE-IMIS Resource";
  let title = normalizeTerm3Text(raw);
  if (meta.term && !/\bterm\s*3\b/i.test(title)) {
    title = `${title} — Term 3`;
  }
  return title;
}

function publicPdfPassword() {
  return String(process.env.RESOURCE_PDF_USER_PASSWORD || DEFAULT_USER_PASSWORD).trim();
}

function ownerPdfPassword() {
  return String(process.env.RESOURCE_PDF_OWNER_PASSWORD || `SSD-OWNER-${publicPdfPassword()}`).trim();
}

function pdfjsWorkerUrl() {
  try {
    const pkgDir = path.dirname(require.resolve("pdfjs-dist/package.json"));
    return pathToFileURL(path.join(pkgDir, "legacy/build/pdf.worker.mjs")).href;
  } catch (_) {
    return "";
  }
}

function pdfjsStandardFontUrl() {
  try {
    const pkgDir = path.dirname(require.resolve("pdfjs-dist/package.json"));
    return pathToFileURL(path.join(pkgDir, "standard_fonts/")).href;
  } catch (_) {
    return "";
  }
}

function loadCreateCanvas() {
  try {
    return require("canvas").createCanvas;
  } catch (_) {
    return null;
  }
}

async function extractTextFromFile(absPath, mimeType = "") {
  const ext = path.extname(absPath).toLowerCase();
  const mime = String(mimeType || "").toLowerCase();

  if (ext === ".pdf" || mime.includes("pdf")) {
    try {
      const pdfParse = require("pdf-parse");
      const buf = fs.readFileSync(absPath);
      const parsed = await pdfParse(buf);
      return String(parsed.text || "").trim() || "";
    } catch (_) {
      return "";
    }
  }

  if (ext === ".docx" || mime.includes("wordprocessingml")) {
    try {
      const mammoth = require("mammoth");
      const result = await mammoth.extractRawText({ path: absPath });
      return String(result.value || "").trim();
    } catch (_) {
      return "";
    }
  }

  if (ext === ".xlsx" || ext === ".xls" || mime.includes("spreadsheet") || mime.includes("excel")) {
    try {
      const ExcelJS = require("exceljs");
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(absPath);
      const lines = [];
      workbook.eachSheet((sheet) => {
        lines.push(`[${sheet.name}]`);
        sheet.eachRow((row) => {
          const cells = [];
          row.eachCell({ includeEmpty: false }, (cell) => {
            cells.push(String(cell.text || cell.value || "").trim());
          });
          if (cells.length) lines.push(cells.join(" | "));
        });
      });
      return lines.join("\n").trim();
    } catch (_) {
      return "";
    }
  }

  try {
    return fs.readFileSync(absPath, "utf8");
  } catch (_) {
    return "";
  }
}

function renderLicenseNoticePage(doc) {
  doc.save();
  doc.rect(50, 50, doc.page.width - 100, doc.page.height - 100).lineWidth(2).stroke("#C9A227");
  doc.restore();

  doc.fontSize(13).fillColor("#7a5c0a").text(LICENSE_NOTICE_TITLE, 70, 72, {
    width: doc.page.width - 140,
    align: "center"
  });
  doc.fontSize(9).fillColor("#0f172a").text(LICENSE_NOTICE_BODY, 70, 108, {
    width: doc.page.width - 140,
    align: "left",
    lineGap: 4
  });
  doc.fontSize(8).fillColor("#dc2626").text(UNAUTHORIZED_SHORT, 70, doc.page.height - 88, {
    width: doc.page.width - 140,
    align: "center"
  });
}

function buildSourcePdfBuffer({ meta, body, includeLicense = false }) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const doc = new PDFDocument({ size: "A4", margin: 50, pdfVersion: "1.7" });
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    if (includeLicense) {
      renderLicenseNoticePage(doc);
      doc.addPage();
    }

    renderBrandedDocument(doc, meta, body);
    doc.end();
  });
}

async function rasterizePdfToJpegs(pdfBuffer, scale = 2.2) {
  const createCanvas = loadCreateCanvas();
  const workerSrc = pdfjsWorkerUrl();
  if (!createCanvas || !workerSrc) return [];

  let pdfjs;
  try {
    pdfjs = require("pdfjs-dist/legacy/build/pdf.mjs");
  } catch (_) {
    return [];
  }

  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(pdfBuffer),
    standardFontDataUrl: pdfjsStandardFontUrl(),
    disableFontFace: true,
    useSystemFonts: true
  }).promise;

  const images = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    images.push(canvas.toBuffer("image/jpeg", { quality: 0.9, progressive: true }));
  }
  return images;
}

function drawWatermark(doc) {
  const w = doc.page.width;
  const h = doc.page.height;
  doc.save();
  doc.opacity(0.1);
  doc.rotate(-28, { origin: [w / 2, h / 2] });
  doc.fontSize(20).fillColor("#C9A227").text("THE-IMIS — UNAUTHORIZED CONVERSION PROHIBITED", 40, h / 2 - 10, {
    width: w - 80,
    align: "center"
  });
  doc.restore();
  doc.save();
  doc.opacity(0.06);
  doc.fontSize(10).fillColor("#64748b").text(UNAUTHORIZED_SHORT, 50, h - 36, {
    width: w - 100,
    align: "center"
  });
  doc.restore();
}

function buildFlatImagePdf(pageImages, meta = {}) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const options = {
      size: "A4",
      margin: 0,
      pdfVersion: "1.7",
      userPassword: publicPdfPassword(),
      ownerPassword: ownerPdfPassword(),
      permissions: {
        printing: "highResolution",
        modifying: false,
        copying: false,
        annotating: false,
        contentAccessibility: false,
        documentAssembly: false
      }
    };
    const doc = new PDFDocument(options);
    doc.info.Title = String(meta.title || "THE-IMIS Resource");
    doc.info.Author = PLATFORM_COMPANY_NAME;
    doc.info.Subject = UNAUTHORIZED_SHORT;
    doc.info.Keywords = "THE-IMIS, read-only, no-conversion, licensed";
    doc.info.Creator = "THE-IMIS Public Resource Library";

    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    pageImages.forEach((jpeg, idx) => {
      if (idx > 0) doc.addPage();
      const pw = doc.page.width;
      const ph = doc.page.height;
      doc.image(jpeg, 0, 0, { width: pw, height: ph });
      drawWatermark(doc);
    });

    doc.end();
  });
}

async function buildProtectedDownloadPdf(absPath, meta = {}) {
  const ext = path.extname(absPath).toLowerCase();
  const mime = String(meta.mime_type || "").toLowerCase();
  const rawBody = await extractTextFromFile(absPath, meta.mime_type);
  const body = normalizeTerm3Text(rawBody || meta.description || meta.title || "");
  const title = buildDisplayTitle({ ...meta, term: meta.term || "Term 3" });
  const fullMeta = { ...meta, title, term: meta.term || "Term 3" };

  if ((ext === ".pdf" || mime.includes("pdf")) && fs.existsSync(absPath)) {
    try {
      const originalBuf = fs.readFileSync(absPath);
      const pageImages = await rasterizePdfToJpegs(originalBuf);
      if (pageImages.length) {
        return buildFlatImagePdf(pageImages, fullMeta);
      }
    } catch (err) {
      console.warn("[resource-pdf] original PDF rasterize failed:", err.message);
    }
  }

  const sourceBuf = await buildSourcePdfBuffer({
    meta: fullMeta,
    body,
    includeLicense: true
  });

  try {
    const pageImages = await rasterizePdfToJpegs(sourceBuf);
    if (pageImages.length) {
      return buildFlatImagePdf(pageImages, fullMeta);
    }
  } catch (err) {
    console.warn("[resource-pdf] rasterize failed, using encrypted text fallback:", err.message);
  }

  return buildEncryptedTextFallback(fullMeta, body);
}

function buildEncryptedTextFallback(meta, body) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const doc = new PDFDocument({
      size: "A4",
      margin: 50,
      pdfVersion: "1.7",
      userPassword: publicPdfPassword(),
      ownerPassword: ownerPdfPassword(),
      permissions: {
        printing: "highResolution",
        modifying: false,
        copying: false,
        annotating: false,
        contentAccessibility: false,
        documentAssembly: false
      }
    });
    doc.info.Subject = UNAUTHORIZED_SHORT;
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    renderLicenseNoticePage(doc);
    doc.addPage();
    renderBrandedDocument(doc, meta, body);
    doc.end();
  });
}

async function buildSsdMasterPdf(absPath, meta = {}) {
  const rawBody = await extractTextFromFile(absPath, meta.mime_type);
  const body = normalizeTerm3Text(rawBody || meta.description || meta.title || "");
  const title = buildDisplayTitle({ ...meta, term: meta.term || "Term 3" });
  return buildSourcePdfBuffer({
    meta: { ...meta, title, term: meta.term || "Term 3" },
    body,
    includeLicense: false
  });
}

module.exports = {
  LICENSE_NOTICE_TITLE,
  LICENSE_NOTICE_BODY,
  UNAUTHORIZED_SHORT,
  publicPdfPassword,
  ownerPdfPassword,
  buildProtectedDownloadPdf,
  buildSsdMasterPdf
};
