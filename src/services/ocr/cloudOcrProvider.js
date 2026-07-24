"use strict";

const pdfParse = require("pdf-parse");

const PROVIDER = String(process.env.OCR_PROVIDER || "none").toLowerCase();

async function runGoogleVision(buffer, mimeType) {
  const apiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY || process.env.GOOGLE_VISION_API_KEY;
  if (!apiKey) throw new Error("GOOGLE_CLOUD_VISION_API_KEY is not configured.");
  const base64 = buffer.toString("base64");
  const res = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [{
        image: { content: base64 },
        features: [{ type: "DOCUMENT_TEXT_DETECTION" }]
      }]
    })
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Google Vision OCR failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  const text = data?.responses?.[0]?.fullTextAnnotation?.text || data?.responses?.[0]?.textAnnotations?.[0]?.description || "";
  if (!text.trim()) throw new Error("Google Vision returned no text.");
  return text;
}

async function runPdfTextExtract(buffer) {
  const parsed = await pdfParse(buffer);
  const text = String(parsed?.text || "").trim();
  if (!text) throw new Error("PDF has no extractable text layer. Use a scanned-image OCR provider or upload XLSX/DOCX instead.");
  return text;
}

async function runHandwritingOcr(buffer, ext) {
  const lower = String(ext || "").toLowerCase().replace(/^\./, "");
  if (lower === "pdf") {
    try {
      return await runPdfTextExtract(buffer);
    } catch (pdfErr) {
      if (PROVIDER === "google") return runGoogleVision(buffer, "application/pdf");
      throw pdfErr;
    }
  }
  if (PROVIDER === "google") {
    const mime = ["jpg", "jpeg"].includes(lower) ? "image/jpeg" : lower === "png" ? "image/png" : "application/octet-stream";
    return runGoogleVision(buffer, mime);
  }
  throw new Error(
    "Handwritten image OCR requires OCR_PROVIDER=google with GOOGLE_CLOUD_VISION_API_KEY, or upload XLSX/DOCX for typed lists."
  );
}

function getOcrProviderInfo() {
  return {
    provider: PROVIDER,
    googleConfigured: Boolean(process.env.GOOGLE_CLOUD_VISION_API_KEY || process.env.GOOGLE_VISION_API_KEY),
    note: PROVIDER === "none"
      ? "PDF text-layer extraction only; images need OCR_PROVIDER=google."
      : `Using OCR provider: ${PROVIDER}`
  };
}

module.exports = { runHandwritingOcr, runPdfTextExtract, getOcrProviderInfo };
