"use strict";



const PDFDocument = require("pdfkit");

const { htmlToPdfBuffer } = require("./htmlToPdfService");

const { renderMeritReportHtml } = require("./meritReportHtmlRenderer");



const PUBLIC_BASE = String(process.env.IMIS_PUBLIC_BASE_URL || "https://www.theimis.com").replace(/\/$/, "");



function meritRowCount(report) {

  return (Array.isArray(report?.fullMeritByGrade) ? report.fullMeritByGrade : [])

    .reduce((n, section) => n + (Array.isArray(section?.rows) ? section.rows.length : 0), 0);

}



function meritPdfTimeoutMs(rowCount) {

  return Math.min(180000, 45000 + rowCount * 40);

}



function resolveReportAssetUrls(report) {

  if (!report || typeof report !== "object") return report;

  const inst = report.institution;

  if (!inst?.logoUrl) return report;

  const url = String(inst.logoUrl).trim();

  if (!url || /^https?:\/\//i.test(url) || /^data:/i.test(url)) return report;

  const abs = url.startsWith("/") ? `${PUBLIC_BASE}${url}` : `${PUBLIC_BASE}/${url}`;

  return { ...report, institution: { ...inst, logoUrl: abs } };

}



function buildMeritPdfKitBuffer(report) {

  return new Promise((resolve, reject) => {

    const doc = new PDFDocument({ margin: 36, size: "A4", layout: "landscape" });

    const chunks = [];

    doc.on("data", (chunk) => chunks.push(chunk));

    doc.on("end", () => resolve(Buffer.concat(chunks)));

    doc.on("error", reject);



    const inst = report.institution || {};

    const meta = report.meta || {};

    const exam = report.exam || {};

    const title = meta.reportTitle || report.reportTitle || "Assessment Merit List";



    doc.fontSize(13).text(String(inst.name || inst.institution_name || "Institution"), { align: "center" });

    doc.fontSize(10).text(title, { align: "center" });

    doc.moveDown(0.4);

    doc.fontSize(8).text(

      [

        exam.academicYear || "",

        exam.term || "",

        exam.examType || exam.examSession || "",

        exam.batch || meta.batch ? `Batch ${exam.batch || meta.batch}` : ""

      ].filter(Boolean).join(" · "),

      { align: "center" }

    );

    doc.moveDown(0.6);



    const sections = Array.isArray(report.fullMeritByGrade) ? report.fullMeritByGrade : [];

    if (!sections.length) {

      doc.fontSize(9).text("No merit list rows available for export.", { align: "center" });

      doc.end();

      return;

    }



    for (const section of sections) {

      if (doc.y > doc.page.height - 60) doc.addPage();

      doc.fontSize(9).fillColor("#111").text(String(section.grade || "Merit list"), { underline: true });

      doc.moveDown(0.25);

      doc.fontSize(7).fillColor("#333");

      for (const row of section.rows || []) {

        if (doc.y > doc.page.height - 36) doc.addPage();

        const rank = row.instRank || row.gdPos || "—";

        const mean = Math.round(Number(row.pct ?? row.mean ?? 0));

        const line = [

          String(rank).padEnd(4),

          String(row.adm || "").slice(0, 14).padEnd(14),

          String(row.name || "").slice(0, 28).padEnd(28),

          String(row.stream || "").slice(0, 8).padEnd(8),

          `${mean}%`.padStart(5),

          String(row.band8 || row.band || "").padStart(4)

        ].join("  ");

        doc.text(line);

      }

      doc.moveDown(0.5);

    }



    doc.end();

  });

}



async function buildMeritPdfBuffer(report, opts = {}) {

  const rowCount = meritRowCount(report);

  const timeoutMs = Math.min(meritPdfTimeoutMs(rowCount), 50000);

  const forcePdfkit = Boolean(
    opts.forcePdfkit
    || opts.engine === "pdfkit"
    || String(process.env.MERIT_PDF_FORCE_PDFKIT || "").trim() === "1"
    || (rowCount > 500 && !opts.html && !opts.noPdfkitFallback)
  );

  if (forcePdfkit) {
    return buildMeritPdfKitBuffer(report);
  }

  const htmlSource = typeof opts.html === "string" && opts.html.trim() ? opts.html.trim() : null;

  try {
    const html = htmlSource || renderMeritReportHtml(resolveReportAssetUrls(report));
    return await htmlToPdfBuffer(html, { timeoutMs });
  } catch (browserErr) {
    if (opts.noPdfkitFallback) {
      throw browserErr;
    }
    // eslint-disable-next-line no-console
    console.warn("[merit-pdf] headless browser export failed, using pdfkit fallback:", browserErr.message);
    return buildMeritPdfKitBuffer(report);
  }
}



async function sendMeritReportPdf(res, report, filename, opts = {}) {

  const pdf = await buildMeritPdfBuffer(report, opts);

  const safe = String(filename || "merit-report").replace(/[^\w.-]+/g, "_").replace(/\.pdf$/i, "");

  res.setHeader("Content-Type", "application/pdf");

  res.setHeader("Content-Disposition", `attachment; filename="${safe}.pdf"`);

  res.setHeader("Cache-Control", "no-store");

  res.setHeader("X-Content-Type-Options", "nosniff");

  res.send(pdf);

}



module.exports = { sendMeritReportPdf, renderMeritReportHtml, buildMeritPdfBuffer };

