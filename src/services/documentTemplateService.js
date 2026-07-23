"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const db = require("../config/db");
const { query } = db;
const examPaperDesignService = require("./examPaperDesignService");

const TEMPLATES_ROOT = path.join(process.cwd(), "uploads", "templates");
const MAX_TEMPLATE_BYTES = Number(process.env.DOC_TEMPLATE_MAX_BYTES || 10 * 1024 * 1024);
const ALLOWED_MIME = new Set([
  "text/html",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
]);

const EXAM_LAYOUT_SAMPLES = [
  {
    template_type: "exam-layout-unified-ab",
    name: "Unified Structure — Section A & B",
    module_key: "exam-generation",
    structure: "unified",
    detail: "A_B"
  },
  {
    template_type: "exam-layout-section-abc",
    name: "Section A, B & C",
    module_key: "exam-generation",
    structure: "structured",
    detail: "A_B_C"
  },
  {
    template_type: "exam-layout-multisection-pp12",
    name: "Multi-section PP1 & PP2",
    module_key: "exam-generation",
    structure: "multi-section",
    detail: "PAPER_1_2"
  },
  {
    template_type: "exam-layout-multisection-pp123",
    name: "Multi-section PP1, PP2 & PP3",
    module_key: "exam-generation",
    structure: "multi-section",
    detail: "PAPER_1_2_3"
  }
];

/** Full template catalog — seeded on server start when missing (rev125). */
const TEMPLATE_CATALOG = [
  { template_type: "report-card", name: "Report Card Sample", module_key: "assessment-reports" },
  { template_type: "exam-paper", name: "Exam Paper Sample", module_key: "exam-generation" },
  { template_type: "fee-statement", name: "Fee Statement Sample", module_key: "finance-fee-payments" },
  { template_type: "progress-report", name: "Progress Report Sample", module_key: "progress-reports" },
  { template_type: "letter", name: "Institutional Letter Sample", module_key: "hr-institutional-letters" },
  { template_type: "certificate", name: "Certificate Sample", module_key: "hr-institutional-letters" },
  { template_type: "admission-form", name: "Admission Form Sample", module_key: "admission" },
  { template_type: "admission-letter", name: "Admission Letter Sample", module_key: "admission-letter" },
  { template_type: "transfer-letter", name: "Transfer Letter Sample", module_key: "hr-institutional-letters" },
  { template_type: "recommendation-letter", name: "Recommendation Letter Sample", module_key: "hr-institutional-letters" },
  { template_type: "payslip", name: "Payslip Sample", module_key: "finance-payroll" },
  { template_type: "receipt", name: "Receipt Sample", module_key: "finance-fee-payments" },
  { template_type: "invoice", name: "Invoice Sample", module_key: "finance-procurement" },
  { template_type: "bom-minutes", name: "BOM Minutes Sample", module_key: "management-bom" },
  { template_type: "staff-id-card", name: "Staff ID Card Sample", module_key: "hr-institutional-letters" },
  { template_type: "cbc-assessment-template", name: "CBC Assessment Template", module_key: "exam-generation" },
  { template_type: "cbc-exam-template", name: "CBC Exam Template", module_key: "exam-generation" },
  { template_type: "cbc-script-template", name: "CBC Script Template", module_key: "exam-generation" },
  { template_type: "cbc-report-template", name: "CBC Report Template", module_key: "assessment-reports" },
  { template_type: "schemes-of-work", name: "Schemes of Work Sample", module_key: "teacher-professional-schemes" },
  { template_type: "lesson-plan", name: "Lesson Plan Sample", module_key: "teacher-professional-lesson-plans" },
  { template_type: "lesson-notes", name: "Lesson Notes Sample", module_key: "teacher-professional-lesson-notes" },
  { template_type: "record-of-work", name: "Record of Work Sample", module_key: "teacher-professional-record-of-work" },
  { template_type: "mark-book", name: "Mark Book Sample", module_key: "teacher-professional-mark-books" },
  { template_type: "learner-register", name: "Learner Register Sample", module_key: "institutional-registers" },
  { template_type: "staff-register", name: "Staff Register Sample", module_key: "institutional-registers" },
  { template_type: "attendance-register", name: "Attendance Register Sample", module_key: "institutional-registers" }
];

const DEFAULT_PLACEHOLDERS = [
  "student_name",
  "admission_number",
  "term",
  "mean_score",
  "school_logo",
  "institution_name",
  "grade_or_form",
  "learning_area",
  "exam_type",
  "academic_year",
  "serial_number",
  "qr_code",
  "section_a",
  "section_b",
  "section_c",
  "date"
];

function ensureTemplatesRoot() {
  if (!fs.existsSync(TEMPLATES_ROOT)) {
    fs.mkdirSync(TEMPLATES_ROOT, { recursive: true });
  }
}

function sanitizeFileName(name = "template") {
  return String(name || "template")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 120) || "template";
}

function buildGenericSampleHtml(sample) {
  const title = sample.name || sample.template_type || "IMIS Template";
  const bodyHint =
    sample.template_type?.includes("register")
      ? "<table><tr><th>Name</th><th>ID</th><th>Status</th></tr><tr><td>{{student_name}}</td><td>{{admission_number}}</td><td>Active</td></tr></table>"
      : sample.template_type?.includes("payslip") || sample.template_type === "receipt" || sample.template_type === "invoice"
        ? "<p>Amount: KES {{mean_score}}</p><p>Date: {{date}}</p>"
        : "<div>{{section_a}}</div><div>{{section_b}}</div>";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <style>
    body { font-family: "Times New Roman", Times, serif; margin: 24px; color: #111; }
    .header { text-align: center; border-bottom: 2px solid #0f3860; padding-bottom: 12px; margin-bottom: 18px; }
    .logo { max-height: 72px; margin-bottom: 8px; }
    .meta { font-size: 11pt; margin: 4px 0; }
    .footer { margin-top: 28px; font-size: 9pt; color: #555; text-align: center; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #ccc; padding: 6px 8px; font-size: 10pt; }
  </style>
</head>
<body>
  <header class="header">
    <img class="logo" src="{{school_logo}}" alt="School logo" onerror="this.style.display='none'" />
    <h1>{{institution_name}}</h1>
    <p class="meta">${title}</p>
    <p class="meta">Learner: {{student_name}} · Adm: {{admission_number}} · {{grade_or_form}} · {{term}} · {{academic_year}}</p>
  </header>
  ${bodyHint}
  <div class="footer">Generated by IMIS · www.theimis.com · {{date}}</div>
</body>
</html>`;
}

function examLayoutStructureFromSample(sample = {}) {
  const detail = String(sample.detail || "").toUpperCase();
  if (sample.structure === "structured" || detail === "A_B_C") return "structured";
  if (sample.structure === "multi-section" || detail === "PAPER_1_2_3" || detail === "PAPER_1_2") {
    return "multi-section";
  }
  return "unified";
}

function buildExamLayoutSampleHtml(sample) {
  const structure = examLayoutStructureFromSample(sample);
  const built = examPaperDesignService.buildExamDesignHtml(structure, {
    institution_name: "{{institution_name}}",
    school_logo: "{{school_logo}}",
    learning_area: "{{learning_area}}",
    grade_or_form: "{{grade_or_form}}",
    exam_type: "{{exam_type}}",
    academic_year: "{{academic_year}}",
    term: "{{term}}",
    duration: "{{duration}}",
    institution_code: "{{institution_code}}",
    structure_label: sample.name || "{{structure_label}}",
    serial_number: "{{serial_number}}",
    qr_code: "{{qr_code}}",
    section_a: "<div class=\"exam-template-slot\">{{section_a}}</div>",
    section_b: "<div class=\"exam-template-slot\">{{section_b}}</div>",
    section_c: "<div class=\"exam-template-slot\">{{section_c}}</div>",
    date: "{{date}}",
    page_label: "{{page_label}}"
  });
  return built.html;
}

async function refreshExamLayoutTemplateFiles() {
  ensureTemplatesRoot();
  let updated = 0;
  for (const sample of EXAM_LAYOUT_SAMPLES) {
    const rows = await query(
      `SELECT id, file_path FROM document_templates
       WHERE module_key = ? AND template_type = ? AND archived_at IS NULL
       ORDER BY is_active DESC, version DESC, id DESC LIMIT 1`,
      [sample.module_key, sample.template_type]
    );
    const html = buildSampleHtml(sample);
    if (rows[0]?.file_path) {
      const safe = String(rows[0].file_path || "").replace(/\.\./g, "").replace(/^[/\\]+/, "");
      const absolute = path.join(TEMPLATES_ROOT, safe);
      if (absolute.startsWith(TEMPLATES_ROOT)) {
        fs.mkdirSync(path.dirname(absolute), { recursive: true });
        fs.writeFileSync(absolute, html, "utf8");
        updated += 1;
        continue;
      }
    }
    const versionDir = path.join(TEMPLATES_ROOT, sanitizeFileName(sample.module_key), "1");
    fs.mkdirSync(versionDir, { recursive: true });
    const fileName = `${sample.template_type}-sample.html`;
    fs.writeFileSync(path.join(versionDir, fileName), html, "utf8");
    updated += 1;
  }
  return updated;
}

function buildSampleHtml(sample) {
  if (sample.structure && sample.detail) {
    return buildExamLayoutSampleHtml(sample);
  }
  return buildGenericSampleHtml(sample);
}

async function logAudit({ templateId, action, userId, institutionId = null, details = null }) {
  let instId = institutionId;
  if (!instId && userId) {
    const rows = await query(`SELECT institution_id FROM users WHERE id = ? LIMIT 1`, [userId]);
    instId = rows[0]?.institution_id || null;
  }
  await query(
    `INSERT INTO template_audit_log (template_id, institution_id, action, actor_user_id, details_json)
     VALUES (?, ?, ?, ?, ?)`,
    [templateId, instId, action, userId || null, details ? JSON.stringify(details) : null]
  );
}

async function snapshotVersion(templateRow, userId, note = "") {
  if (!templateRow?.id) return;
  await query(
    `INSERT INTO document_template_versions
      (template_id, version, file_path, mime_type, placeholders_json, snapshot_note, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      templateRow.id,
      templateRow.version,
      templateRow.file_path,
      templateRow.mime_type,
      templateRow.placeholders_json,
      note || null,
      userId || null
    ]
  );
}

async function listTemplates({ moduleKey = "", templateType = "", includeArchived = false } = {}) {
  let sql = `SELECT id, name, module_key, template_type, version, file_path, mime_type,
                    placeholders_json, is_active, uploaded_by, created_at, archived_at
             FROM document_templates WHERE 1=1`;
  const params = [];
  if (!includeArchived) {
    sql += " AND archived_at IS NULL";
  }
  if (moduleKey) {
    sql += " AND module_key = ?";
    params.push(moduleKey);
  }
  if (templateType) {
    sql += " AND template_type = ?";
    params.push(templateType);
  }
  sql += " ORDER BY module_key ASC, template_type ASC, is_active DESC, version DESC, id DESC LIMIT 500";
  return query(sql, params);
}

async function getTemplateById(id) {
  const rows = await query(
    `SELECT id, name, module_key, template_type, version, file_path, mime_type,
            placeholders_json, is_active, uploaded_by, created_at, archived_at
     FROM document_templates WHERE id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function getVersionHistory(templateId) {
  return query(
    `SELECT id, template_id, version, file_path, mime_type, snapshot_note, created_by, created_at
     FROM document_template_versions
     WHERE template_id = ?
     ORDER BY id DESC LIMIT 100`,
    [templateId]
  );
}

async function readTemplateFile(relativePath) {
  const safe = String(relativePath || "").replace(/\.\./g, "").replace(/^[/\\]+/, "");
  const absolute = path.join(TEMPLATES_ROOT, safe);
  if (!absolute.startsWith(TEMPLATES_ROOT)) {
    throw new Error("Invalid template path.");
  }
  if (!fs.existsSync(absolute)) {
    throw new Error("Template file not found on disk.");
  }
  return fs.readFileSync(absolute);
}

async function uploadTemplate({
  file,
  name,
  moduleKey,
  templateType,
  placeholders = DEFAULT_PLACEHOLDERS,
  userId
}) {
  ensureTemplatesRoot();
  if (!file?.buffer && !file?.path) {
    throw new Error("file is required.");
  }
  const mime = String(file.mimetype || "").toLowerCase();
  if (!ALLOWED_MIME.has(mime)) {
    throw new Error("Unsupported MIME type. Allowed: HTML, DOCX, PDF.");
  }
  const size = Number(file.size || 0);
  if (size > MAX_TEMPLATE_BYTES) {
    throw new Error(`File exceeds maximum size of ${Math.round(MAX_TEMPLATE_BYTES / (1024 * 1024))}MB.`);
  }

  const versionRows = await query(
    `SELECT COALESCE(MAX(version), 0) AS max_version
     FROM document_templates
     WHERE module_key = ? AND template_type = ? AND archived_at IS NULL`,
    [moduleKey, templateType]
  );
  const nextVersion = Number(versionRows[0]?.max_version || 0) + 1;
  const versionDir = path.join(TEMPLATES_ROOT, sanitizeFileName(moduleKey), String(nextVersion));
  fs.mkdirSync(versionDir, { recursive: true });
  const ext = path.extname(file.originalname || "") || (mime.includes("html") ? ".html" : mime.includes("pdf") ? ".pdf" : ".docx");
  const storedName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${sanitizeFileName(name)}${ext}`;
  const absolutePath = path.join(versionDir, storedName);
  const relativePath = path.join(sanitizeFileName(moduleKey), String(nextVersion), storedName).replace(/\\/g, "/");

  if (file.buffer) {
    fs.writeFileSync(absolutePath, file.buffer);
  } else {
    fs.copyFileSync(file.path, absolutePath);
  }

  const result = await query(
    `INSERT INTO document_templates
      (name, module_key, template_type, version, file_path, mime_type, placeholders_json, is_active, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      name,
      moduleKey,
      templateType,
      nextVersion,
      relativePath,
      mime,
      JSON.stringify(placeholders),
      userId || null
    ]
  );
  const templateId = result.insertId;
  await logAudit({ templateId, action: "UPLOAD", userId, details: { module_key: moduleKey, template_type: templateType, version: nextVersion } });
  return getTemplateById(templateId);
}

async function activateTemplate(templateId, userId) {
  const row = await getTemplateById(templateId);
  if (!row || row.archived_at) {
    throw new Error("Template not found.");
  }
  await snapshotVersion(row, userId, "Pre-activation snapshot");
  await query(
    `UPDATE document_templates SET is_active = 0
     WHERE module_key = ? AND template_type = ? AND id <> ? AND archived_at IS NULL`,
    [row.module_key, row.template_type, templateId]
  );
  await query(`UPDATE document_templates SET is_active = 1 WHERE id = ?`, [templateId]);
  await logAudit({ templateId, action: "ACTIVATE", userId });
  return getTemplateById(templateId);
}

async function deactivateTemplate(templateId, userId) {
  const row = await getTemplateById(templateId);
  if (!row) throw new Error("Template not found.");
  await query(`UPDATE document_templates SET is_active = 0 WHERE id = ?`, [templateId]);
  await logAudit({ templateId, action: "DEACTIVATE", userId });
  return getTemplateById(templateId);
}

async function archiveTemplate(templateId, userId) {
  const row = await getTemplateById(templateId);
  if (!row) throw new Error("Template not found.");
  await query(
    `UPDATE document_templates SET is_active = 0, archived_at = NOW() WHERE id = ?`,
    [templateId]
  );
  await logAudit({ templateId, action: "ARCHIVE", userId });
  return getTemplateById(templateId);
}

async function rollbackTemplate(templateId, versionHistoryId, userId) {
  const row = await getTemplateById(templateId);
  if (!row || row.archived_at) throw new Error("Template not found.");
  const historyRows = await query(
    `SELECT id, version, file_path, mime_type, placeholders_json
     FROM document_template_versions
     WHERE template_id = ? AND id = ?
     LIMIT 1`,
    [templateId, versionHistoryId]
  );
  const history = historyRows[0];
  if (!history) throw new Error("Version history entry not found.");
  await snapshotVersion(row, userId, `Rollback from version history #${versionHistoryId}`);
  await query(
    `UPDATE document_templates
     SET file_path = ?, mime_type = ?, version = ?, placeholders_json = ?, updated_at = NOW()
     WHERE id = ?`,
    [history.file_path, history.mime_type, history.version, history.placeholders_json, templateId]
  );
  await logAudit({ templateId, action: "ROLLBACK", userId, details: { version_history_id: versionHistoryId } });
  return activateTemplate(templateId, userId);
}

async function seedTemplateSamples(samples = [], userId = null) {
  ensureTemplatesRoot();
  let seeded = 0;
  for (const sample of samples) {
    const existing = await query(
      `SELECT id FROM document_templates
       WHERE module_key = ? AND template_type = ? AND archived_at IS NULL
       LIMIT 1`,
      [sample.module_key, sample.template_type]
    );
    if (existing.length) continue;

    const version = 1;
    const versionDir = path.join(TEMPLATES_ROOT, sanitizeFileName(sample.module_key), String(version));
    fs.mkdirSync(versionDir, { recursive: true });
    const fileName = `${sample.template_type}-sample.html`;
    const relativePath = path.join(sanitizeFileName(sample.module_key), String(version), fileName).replace(/\\/g, "/");
    const absolutePath = path.join(versionDir, fileName);
    fs.writeFileSync(absolutePath, buildSampleHtml(sample), "utf8");

    const result = await query(
      `INSERT INTO document_templates
        (name, module_key, template_type, version, file_path, mime_type, placeholders_json, is_active, uploaded_by)
       VALUES (?, ?, ?, ?, ?, 'text/html', ?, 1, ?)`,
      [
        sample.name,
        sample.module_key,
        sample.template_type,
        version,
        relativePath,
        JSON.stringify(DEFAULT_PLACEHOLDERS),
        userId
      ]
    );
    await logAudit({ templateId: result.insertId, action: "SEED_SAMPLE", userId, details: { template_type: sample.template_type } });
    seeded += 1;
  }
  return seeded;
}

async function seedExamLayoutSamples(userId = null) {
  const seeded = await seedTemplateSamples(EXAM_LAYOUT_SAMPLES, userId);
  return { seeded, samples: EXAM_LAYOUT_SAMPLES };
}

async function seedTemplateCatalog(userId = null) {
  const seeded = await seedTemplateSamples(TEMPLATE_CATALOG, userId);
  return { seeded, samples: TEMPLATE_CATALOG };
}

async function seedAllTemplateSamples(userId = null) {
  const exam = await seedExamLayoutSamples(userId);
  const catalog = await seedTemplateCatalog(userId);
  return {
    seeded: Number(exam.seeded || 0) + Number(catalog.seeded || 0),
    exam_layouts: exam.seeded,
    catalog: catalog.seeded
  };
}

/** Grouped catalog for rev128 template hub UI. */
const CATALOG_GROUPS = [
  {
    id: "exam-papers",
    label: "Exam Papers",
    icon: "fa-file-lines",
    color: "#2563eb",
    types: [
      { template_type: "exam-paper", name: "Exam Paper", module_key: "exam-generation" },
      ...EXAM_LAYOUT_SAMPLES.map((s) => ({
        template_type: s.template_type,
        name: s.name,
        module_key: s.module_key
      }))
    ]
  },
  {
    id: "reports",
    label: "Reports",
    icon: "fa-chart-column",
    color: "#059669",
    types: [
      { template_type: "report-card", name: "Report Card", module_key: "assessment-reports" },
      { template_type: "progress-report", name: "Progress Report", module_key: "progress-reports" },
      { template_type: "cbc-report-template", name: "CBC Report", module_key: "assessment-reports" },
      { template_type: "fee-statement", name: "Fee Statement", module_key: "finance-fee-payments" }
    ]
  },
  {
    id: "letters",
    label: "Letters",
    icon: "fa-envelope",
    color: "#d97706",
    types: [
      { template_type: "letter", name: "Institutional Letter", module_key: "hr-institutional-letters" },
      { template_type: "admission-letter", name: "Admission Letter", module_key: "admission-letter" },
      { template_type: "transfer-letter", name: "Transfer Letter", module_key: "hr-institutional-letters" },
      { template_type: "recommendation-letter", name: "Recommendation Letter", module_key: "hr-institutional-letters" }
    ]
  },
  {
    id: "teacher-docs",
    label: "Teacher Docs",
    icon: "fa-chalkboard-user",
    color: "#7c3aed",
    types: [
      { template_type: "schemes-of-work", name: "Schemes of Work", module_key: "teacher-professional-schemes" },
      { template_type: "lesson-plan", name: "Lesson Plan", module_key: "teacher-professional-lesson-plans" },
      { template_type: "lesson-notes", name: "Lesson Notes", module_key: "teacher-professional-lesson-notes" },
      { template_type: "record-of-work", name: "Record of Work", module_key: "teacher-professional-record-of-work" },
      { template_type: "mark-book", name: "Mark Book", module_key: "teacher-professional-mark-books" }
    ]
  },
  {
    id: "registers",
    label: "Registers",
    icon: "fa-book",
    color: "#0d9488",
    types: [
      { template_type: "learner-register", name: "Learner Register", module_key: "institutional-registers" },
      { template_type: "staff-register", name: "Staff Register", module_key: "institutional-registers" },
      { template_type: "attendance-register", name: "Attendance Register", module_key: "institutional-registers" }
    ]
  },
  {
    id: "cbc-layouts",
    label: "CBC Layouts",
    icon: "fa-layer-group",
    color: "#dc2626",
    types: [
      { template_type: "cbc-assessment-template", name: "CBC Assessment", module_key: "exam-generation" },
      { template_type: "cbc-exam-template", name: "CBC Exam", module_key: "exam-generation" },
      { template_type: "cbc-script-template", name: "CBC Script", module_key: "exam-generation" },
      { template_type: "certificate", name: "Certificate", module_key: "hr-institutional-letters" },
      { template_type: "admission-form", name: "Admission Form", module_key: "admission" },
      { template_type: "payslip", name: "Payslip", module_key: "finance-payroll" },
      { template_type: "receipt", name: "Receipt", module_key: "finance-fee-payments" },
      { template_type: "invoice", name: "Invoice", module_key: "finance-procurement" },
      { template_type: "bom-minutes", name: "BOM Minutes", module_key: "management-bom" },
      { template_type: "staff-id-card", name: "Staff ID Card", module_key: "hr-institutional-letters" }
    ]
  }
];

function getCatalogForApi() {
  const flat = [];
  for (const group of CATALOG_GROUPS) {
    for (const row of group.types) {
      flat.push({ ...row, group_id: group.id, group_label: group.label });
    }
  }
  return { groups: CATALOG_GROUPS, types: flat, total: flat.length };
}

function findCatalogEntry(templateType) {
  for (const group of CATALOG_GROUPS) {
    const hit = group.types.find((t) => t.template_type === templateType);
    if (hit) return { ...hit, group_id: group.id, group_label: group.label };
  }
  return null;
}

function buildRuleBasedHtml(templateType, moduleKey, note = "") {
  const layout = EXAM_LAYOUT_SAMPLES.find((s) => s.template_type === templateType);
  if (layout) return buildSampleHtml(layout);
  const catalog = TEMPLATE_CATALOG.find((s) => s.template_type === templateType);
  if (catalog) return buildSampleHtml(catalog);
  return buildGenericSampleHtml({
    template_type: templateType,
    name: findCatalogEntry(templateType)?.name || templateType,
    module_key: moduleKey || "exam-generation",
    note
  });
}

async function tryOpenAiTemplateHtml({ mode, templateType, moduleKey, currentHtml = "", instructions = "" }) {
  const apiKey = String(process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) return null;
  try {
    const OpenAI = require("openai");
    const client = new OpenAI({ apiKey });
    const system =
      "You are an IMIS document template designer for Kenyan CBC schools. Return ONLY valid HTML with {{placeholders}} like {{student_name}}, {{institution_name}}, {{school_logo}}, {{grade_or_form}}, {{learning_area}}, {{term}}, {{section_a}}, {{section_b}}, {{section_c}}, {{date}}. Use professional Times New Roman styling, navy #0f3860 accents, print-friendly layout.";
    const user =
      mode === "redesign"
        ? `Redesign this ${templateType} template (module: ${moduleKey}). Instructions: ${instructions || "Modernize colors and spacing while keeping placeholders."}\n\nCurrent HTML:\n${String(currentHtml || "").slice(0, 12000)}`
        : `Generate a new ${templateType} HTML template for module ${moduleKey}. Instructions: ${instructions || "Professional Kenyan school document with header, body, footer."}`;
    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_TEMPLATE_MODEL || "gpt-4o-mini",
      temperature: 0.35,
      max_tokens: 4000,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user }
      ]
    });
    let html = String(completion.choices?.[0]?.message?.content || "").trim();
    const fence = html.match(/```(?:html)?\s*([\s\S]*?)```/i);
    if (fence) html = fence[1].trim();
    if (html.length > 200 && html.includes("<")) return html;
  } catch (_) {
    return null;
  }
  return null;
}

async function aiGenerateTemplate({ templateType, moduleKey, instructions = "" }) {
  const entry = findCatalogEntry(templateType);
  const mod = moduleKey || entry?.module_key || "exam-generation";
  const aiHtml = await tryOpenAiTemplateHtml({ mode: "generate", templateType, moduleKey: mod, instructions });
  const html = aiHtml || buildRuleBasedHtml(templateType, mod, instructions);
  return {
    html,
    source: aiHtml ? "openai" : "rule_based",
    template_type: templateType,
    module_key: mod
  };
}

async function aiRedesignTemplate({ templateType, moduleKey, currentHtml = "", instructions = "" }) {
  const entry = findCatalogEntry(templateType);
  const mod = moduleKey || entry?.module_key || "exam-generation";
  const baseHtml = currentHtml || buildRuleBasedHtml(templateType, mod);
  const aiHtml = await tryOpenAiTemplateHtml({
    mode: "redesign",
    templateType,
    moduleKey: mod,
    currentHtml: baseHtml,
    instructions
  });
  const html = aiHtml || baseHtml.replace(
    "</head>",
    `<style>/* rule-based refresh */ body { border-top: 4px solid #2563eb; }</style></head>`
  );
  return {
    html,
    source: aiHtml ? "openai" : "rule_based",
    template_type: templateType,
    module_key: mod
  };
}

async function uploadHtmlDraft({ html, name, moduleKey, templateType, userId, activate = false }) {
  ensureTemplatesRoot();
  const buffer = Buffer.from(String(html || ""), "utf8");
  const fakeFile = {
    buffer,
    mimetype: "text/html",
    size: buffer.length,
    originalname: `${templateType || "template"}.html`
  };
  const row = await uploadTemplate({
    file: fakeFile,
    name: name || `${templateType} draft`,
    moduleKey,
    templateType,
    userId
  });
  if (activate) {
    await activateTemplate(row.id, userId);
  }
  return getTemplateById(row.id);
}

module.exports = {
  TEMPLATES_ROOT,
  EXAM_LAYOUT_SAMPLES,
  TEMPLATE_CATALOG,
  DEFAULT_PLACEHOLDERS,
  ALLOWED_MIME,
  MAX_TEMPLATE_BYTES,
  listTemplates,
  getTemplateById,
  getVersionHistory,
  readTemplateFile,
  uploadTemplate,
  activateTemplate,
  deactivateTemplate,
  archiveTemplate,
  rollbackTemplate,
  seedExamLayoutSamples,
  seedTemplateCatalog,
  seedAllTemplateSamples,
  refreshExamLayoutTemplateFiles,
  logAudit,
  CATALOG_GROUPS,
  getCatalogForApi,
  findCatalogEntry,
  buildRuleBasedHtml,
  aiGenerateTemplate,
  aiRedesignTemplate,
  uploadHtmlDraft
};
