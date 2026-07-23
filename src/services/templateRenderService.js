"use strict";

const fs = require("fs");
const path = require("path");
const mammoth = require("mammoth");
const db = require("../config/db");
const { query } = db;
const documentTemplateService = require("./documentTemplateService");
const cacheService = require("./cacheService");

const CACHE_TTL_MS = Math.max(5000, Number(process.env.TEMPLATE_CACHE_TTL_MS || 60000));
const PREVIEW_CACHE_TTL_SEC = Math.max(30, Math.floor(Number(process.env.TEMPLATE_PREVIEW_CACHE_TTL_MS || 120000) / 1000));
const activeCache = new Map();

function invalidateTemplateCache(moduleKey, templateType) {
  if (moduleKey && templateType) {
    activeCache.delete(`${moduleKey}::${templateType}`);
    return;
  }
  activeCache.clear();
}

async function invalidateTemplatePreviewCache(templateId) {
  if (!templateId) return;
  await cacheService.del("template-preview", { id: templateId });
}

function renderPlaceholders(content, data = {}) {
  let output = String(content || "");
  const entries = Object.entries(data || {});
  for (const [key, rawValue] of entries) {
    const value = rawValue === null || rawValue === undefined ? "" : String(rawValue);
    const token = key.startsWith("{{") ? key : `{{${key}}}`;
    const plainKey = token.replace(/^\{\{|\}\}$/g, "");
    const patterns = [
      new RegExp(`\\{\\{\\s*${plainKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\}\\}`, "gi"),
      new RegExp(`\\{\\#${plainKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\}`, "gi")
    ];
    for (const pattern of patterns) {
      output = output.replace(pattern, value);
    }
  }
  return output;
}

async function fetchActiveTemplateRow(moduleKey, templateType) {
  const cacheKey = `${moduleKey}::${templateType}`;
  const cached = activeCache.get(cacheKey);
  if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) {
    return cached.row;
  }

  const rows = await query(
    `SELECT id, name, module_key, template_type, version, file_path, mime_type, placeholders_json, is_active
     FROM document_templates
     WHERE module_key = ? AND template_type = ? AND is_active = 1 AND archived_at IS NULL
     ORDER BY version DESC, id DESC
     LIMIT 1`,
    [moduleKey, templateType]
  );

  let row = rows[0] || null;
  if (!row) {
    const fallbackRows = await query(
      `SELECT id, name, module_key, template_type, version, file_path, mime_type, placeholders_json, is_active
       FROM document_templates
       WHERE module_key = ? AND template_type = ? AND archived_at IS NULL
       ORDER BY version DESC, id DESC
       LIMIT 2`,
      [moduleKey, templateType]
    );
    row = fallbackRows[0] || null;
  }

  activeCache.set(cacheKey, { row, loadedAt: Date.now() });
  return row;
}

async function getActiveTemplateContent(moduleKey, templateType) {
  const row = await fetchActiveTemplateRow(moduleKey, templateType);
  if (!row) return null;
  try {
    const buffer = await documentTemplateService.readTemplateFile(row.file_path);
    return {
      row,
      content: buffer.toString("utf8"),
      mime_type: row.mime_type
    };
  } catch (primaryError) {
    const fallbackRows = await query(
      `SELECT id, file_path, mime_type, version
       FROM document_template_versions
       WHERE template_id = ?
       ORDER BY id DESC LIMIT 1`,
      [row.id]
    );
    if (!fallbackRows.length) throw primaryError;
    const buffer = await documentTemplateService.readTemplateFile(fallbackRows[0].file_path);
    return {
      row,
      content: buffer.toString("utf8"),
      mime_type: fallbackRows[0].mime_type || row.mime_type,
      fallback: true
    };
  }
}

async function renderActiveTemplate(moduleKey, templateType, data = {}) {
  const active = await getActiveTemplateContent(moduleKey, templateType);
  if (!active) {
    return { ok: false, error: "No active template found.", html: "", row: null };
  }
  const rendered = renderPlaceholders(active.content, data);
  return {
    ok: true,
    html: rendered,
    mime_type: active.mime_type,
    template_id: active.row.id,
    template_version: active.row.version,
    fallback: Boolean(active.fallback),
    row: active.row
  };
}

function examLayoutTypeFromStructure(structure, detail) {
  const struct = String(structure || "").toLowerCase();
  const det = String(detail || "").toUpperCase();
  if (struct === "structured" && det === "A_B_C") return "exam-layout-section-abc";
  if (struct === "multi-section" && det === "PAPER_1_2_3") return "exam-layout-multisection-pp123";
  if (struct === "multi-section" && det === "PAPER_1_2") return "exam-layout-multisection-pp12";
  if (struct === "structured" && det === "A_B") return "exam-layout-unified-ab";
  if (struct === "unified") return "exam-layout-unified-ab";
  return "exam-layout-unified-ab";
}

async function renderExamPaperTemplate({ structure, detail, data = {} }) {
  const templateType = examLayoutTypeFromStructure(structure, detail);
  return renderActiveTemplate("exam-generation", templateType, data);
}

function buildSamplePreviewData(overrides = {}) {
  return {
    student_name: "Jane Wanjiku",
    admission_number: "ADM/2026/0042",
    term: "Term One",
    mean_score: "72.5",
    school_logo: "/uploads/public/index-hero-default-sample.png",
    institution_name: "Sample Basic School",
    grade_or_form: "Grade 7",
    learning_area: "Mathematics",
    exam_type: "Midterm",
    academic_year: "2026/2027",
    serial_number: "EXM-G7-MATH-T1-2026",
    qr_code: "https://www.theimis.com/verify/EXM-G7-MATH-T1-2026",
    section_a: "Sample Section A content — multiple choice items appear here.",
    section_b: "Sample Section B content — structured response items appear here.",
    section_c: "Sample Section C content — extended tasks appear here.",
    date: new Date().toISOString().slice(0, 10),
    ...overrides
  };
}

function highlightPlaceholders(html) {
  return String(html || "").replace(
    /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
    '<mark class="tmpl-ph" title="Placeholder">{{$1}}</mark>'
  );
}

function sanitizePreviewHtml(html) {
  let output = String(html || "");
  output = output.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");
  output = output.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  output = output.replace(/javascript:/gi, "");
  return output;
}

function wrapPreviewDocument(html, { watermark = false, title = "Template Preview" } = {}) {
  const body = sanitizePreviewHtml(html);
  const watermarkStyle = watermark
    ? `.tmpl-watermark{position:fixed;inset:0;pointer-events:none;opacity:0.08;font-size:48px;font-weight:bold;color:#0f3860;display:flex;align-items:center;justify-content:center;transform:rotate(-30deg);z-index:9999;}`
    : "";
  const watermarkDiv = watermark ? `<div class="tmpl-watermark">PREVIEW</div>` : "";
  if (/<!DOCTYPE/i.test(body) || /<html[\s>]/i.test(body)) {
    return body.replace(
      /<\/body>/i,
      `${watermarkDiv}<style>.tmpl-ph{background:#fef08a;padding:0 2px;border-radius:2px;}${watermarkStyle}</style></body>`
    );
  }
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>${title}</title>
<style>body{font-family:Segoe UI,Arial,sans-serif;margin:16px;color:#0f172a;}
.tmpl-ph{background:#fef08a;padding:0 2px;border-radius:2px;}${watermarkStyle}</style></head>
<body>${body}${watermarkDiv}</body></html>`;
}

async function convertDocxBufferToHtml(buffer) {
  const result = await mammoth.convertToHtml({ buffer });
  return result.value || "<p>Empty document.</p>";
}

async function buildTemplatePreview({ row, watermark = false, highlight = true }) {
  if (!row?.file_path) {
    return { ok: false, error: "Template file path missing.", preview_mode: "error" };
  }

  const cacheParts = {
    id: row.id,
    version: row.version,
    watermark: watermark ? 1 : 0,
    highlight: highlight ? 1 : 0,
    updated_at: row.updated_at || row.created_at || null
  };
  const cached = await cacheService.getOrSet(
    "template-preview",
    cacheParts,
    PREVIEW_CACHE_TTL_SEC,
    async () => buildTemplatePreviewUncached({ row, watermark, highlight })
  );
  return { ...(cached.value || {}), cache_hit: cached.hit };
}

async function buildTemplatePreviewUncached({ row, watermark = false, highlight = true }) {
  if (!row?.file_path) {
    return { ok: false, error: "Template file path missing.", preview_mode: "error" };
  }

  const sampleData = buildSamplePreviewData();
  const buffer = await documentTemplateService.readTemplateFile(row.file_path);
  const mime = String(row.mime_type || "").toLowerCase();

  if (mime.includes("pdf")) {
    return {
      ok: true,
      preview_mode: "pdf",
      preview_url: `/api/templates/${row.id}/preview-pdf`,
      download_url: `/api/templates/${row.id}/download`,
      sample_data: sampleData,
      mime_type: mime
    };
  }

  if (mime.includes("wordprocessingml") || mime.includes("msword") || row.file_path.endsWith(".docx")) {
    try {
      const docHtml = await convertDocxBufferToHtml(buffer);
      let rendered = renderPlaceholders(docHtml, sampleData);
      if (highlight) rendered = highlightPlaceholders(rendered);
      return {
        ok: true,
        preview_mode: "html",
        preview_html: wrapPreviewDocument(rendered, { watermark, title: row.name }),
        sample_data: sampleData,
        mime_type: mime,
        note: "DOCX converted to HTML preview via mammoth.js"
      };
    } catch (err) {
      return {
        ok: true,
        preview_mode: "fallback",
        preview_html: wrapPreviewDocument(
          `<p>This DOCX template cannot be previewed inline (${err.message}).</p>
           <p><a href="/api/templates/${row.id}/download">Download original file</a></p>`,
          { title: row.name }
        ),
        sample_data: sampleData,
        mime_type: mime
      };
    }
  }

  let rendered = renderPlaceholders(buffer.toString("utf8"), sampleData);
  if (highlight) rendered = highlightPlaceholders(rendered);
  return {
    ok: true,
    preview_mode: "html",
    preview_html: wrapPreviewDocument(rendered, { watermark, title: row.name }),
    sample_data: sampleData,
    mime_type: mime || "text/html"
  };
}

module.exports = {
  invalidateTemplateCache,
  invalidateTemplatePreviewCache,
  renderPlaceholders,
  fetchActiveTemplateRow,
  getActiveTemplateContent,
  renderActiveTemplate,
  renderExamPaperTemplate,
  examLayoutTypeFromStructure,
  buildSamplePreviewData,
  buildTemplatePreview,
  sanitizePreviewHtml,
  wrapPreviewDocument,
  highlightPlaceholders
};
