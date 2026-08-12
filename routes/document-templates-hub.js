"use strict";

/**
 * Document Templates Hub API — backs institution-templates UI (rev128 hub).
 */
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const paths = require("../config/paths");
const REV = "rev397";

const docTpl = require("../src/services/documentTemplateService");
const templateRender = require("../src/services/templateRenderService");
const { validateUploadedFiles } = require("../src/middleware/validateUploadedFiles");
const { TEMPLATE_UPLOAD_MIME } = require("../src/services/uploadValidationService");

paths.ensureEnterpriseLayout();
const templateUploadTempDir = path.join(paths.resolveStorageRoot(), "temp", "template-uploads");
if (!fs.existsSync(templateUploadTempDir)) {
  fs.mkdirSync(templateUploadTempDir, { recursive: true });
}

function clean(v) {
  return String(v ?? "").trim();
}

function mountDocumentTemplatesHub(app, deps) {
  const { auth, asyncHandler, query } = deps;

  const upload = multer({
    storage: multer.diskStorage({
      destination: (_, __, cb) => cb(null, templateUploadTempDir),
      filename: (_, file, cb) => cb(null, `${Date.now()}-${String(file.originalname || "template").replace(/[^a-zA-Z0-9._-]/g, "_")}`)
    }),
    limits: { fileSize: docTpl.MAX_TEMPLATE_BYTES }
  });

  async function ensureSeeded() {
    try {
      const rows = await query(`SELECT COUNT(*) AS c FROM document_templates WHERE archived_at IS NULL`);
      if (Number(rows[0]?.c || 0) < 5) {
        await docTpl.seedAllTemplateSamples([], null);
      }
    } catch (_) { /* table may not exist yet on cold start */ }
  }

  app.get(
    "/api/templates",
    auth,
    asyncHandler(async (_req, res) => {
      await ensureSeeded();
      const rows = await docTpl.listTemplates();
      res.json({ rows, rev: REV, catalog: docTpl.getCatalogForApi() });
    })
  );

  app.get(
    "/api/templates/:id/preview",
    auth,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      const row = await docTpl.getTemplateById(id);
      if (!row) return res.status(404).json({ error: "Template not found." });
      const preview = await templateRender.buildTemplatePreview({ row, watermark: true, highlight: true });
      if (!preview.ok) return res.status(400).json(preview);
      res.json(preview);
    })
  );

  app.get(
    "/api/templates/:id/download",
    auth,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      const row = await docTpl.getTemplateById(id);
      if (!row) return res.status(404).json({ error: "Template not found." });
      const buffer = await docTpl.readTemplateFile(row.file_path);
      const ext = path.extname(row.file_path || "") || ".html";
      res.setHeader("Content-Type", row.mime_type || "application/octet-stream");
      res.setHeader("Content-Disposition", `attachment; filename="${clean(row.name || "template")}${ext}"`);
      res.send(buffer);
    })
  );

  app.get(
    "/api/templates/:id/versions",
    auth,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      const row = await docTpl.getTemplateById(id);
      if (!row) return res.status(404).json({ error: "Template not found." });
      const versions = await docTpl.getVersionHistory(id);
      res.json({ template: row, versions });
    })
  );

  app.post(
    "/api/templates/upload",
    auth,
    upload.single("file"),
    validateUploadedFiles({
      allowedMime: TEMPLATE_UPLOAD_MIME,
      undetectedMime: "text/html",
      maxBytes: docTpl.MAX_TEMPLATE_BYTES
    }),
    asyncHandler(async (req, res) => {
      const file = req.file;
      if (!file) return res.status(400).json({ error: "file is required." });
      const templateType = clean(req.body?.template_type || req.body?.templateType);
      const moduleKey = clean(req.body?.module_key || req.body?.moduleKey);
      const name = clean(req.body?.name || req.body?.title || templateType);
      if (!templateType || !moduleKey) {
        return res.status(400).json({ error: "template_type and module_key are required." });
      }
      const row = await docTpl.uploadTemplate({
        file,
        name,
        moduleKey,
        templateType,
        userId: req.user?.id
      });
      if (file?.path) fs.unlink(file.path, () => {});
      res.status(201).json({ row, message: "Template uploaded." });
    })
  );

  app.post(
    "/api/templates/save-draft",
    auth,
    asyncHandler(async (req, res) => {
      const html = req.body?.html || req.body?.preview_html || "";
      const templateType = clean(req.body?.template_type || req.body?.templateType);
      const moduleKey = clean(req.body?.module_key || req.body?.moduleKey);
      const name = clean(req.body?.name || `${templateType} draft`);
      const activate = req.body?.activate === true || req.body?.activate === 1;
      if (!html || !templateType || !moduleKey) {
        return res.status(400).json({ error: "html, template_type, and module_key are required." });
      }
      const row = await docTpl.uploadHtmlDraft({
        html,
        name,
        moduleKey,
        templateType,
        userId: req.user?.id,
        activate
      });
      templateRender.invalidateTemplateCache(moduleKey, templateType);
      await templateRender.invalidateTemplatePreviewCache(row?.id);
      res.status(201).json({ row, id: row?.id, message: activate ? "Template saved and activated." : "Draft saved." });
    })
  );

  app.post(
    "/api/templates/ai-generate",
    auth,
    asyncHandler(async (req, res) => {
      const templateType = clean(req.body?.template_type || req.body?.templateType);
      const moduleKey = clean(req.body?.module_key || req.body?.moduleKey);
      const instructions = clean(req.body?.instructions || req.body?.prompt || "");
      if (!templateType) return res.status(400).json({ error: "template_type is required." });
      const result = await docTpl.aiGenerateTemplate({ templateType, moduleKey, instructions });
      res.json({
        ...result,
        html: result.html,
        preview_html: templateRender.wrapPreviewDocument(
          templateRender.highlightPlaceholders(result.html),
          { watermark: true, title: templateType }
        )
      });
    })
  );

  app.post(
    "/api/templates/ai-redesign",
    auth,
    asyncHandler(async (req, res) => {
      const templateType = clean(req.body?.template_type || req.body?.templateType);
      const moduleKey = clean(req.body?.module_key || req.body?.moduleKey);
      const currentHtml = req.body?.current_html || req.body?.html || "";
      const instructions = clean(req.body?.instructions || "");
      if (!templateType) return res.status(400).json({ error: "template_type is required." });
      const result = await docTpl.aiRedesignTemplate({ templateType, moduleKey, currentHtml, instructions });
      res.json({
        ...result,
        html: result.html,
        preview_html: templateRender.wrapPreviewDocument(
          templateRender.highlightPlaceholders(result.html),
          { watermark: true, title: templateType }
        )
      });
    })
  );

  app.post(
    "/api/templates/sandbox/test",
    auth,
    asyncHandler(async (req, res) => {
      const templateType = clean(req.body?.template_type || req.body?.templateType);
      const moduleKey = clean(req.body?.module_key || req.body?.moduleKey || "exam-generation");
      const sample = templateRender.buildSamplePreviewData();
      const html = docTpl.buildRuleBasedHtml(templateType, moduleKey, "Sandbox test");
      const rendered = templateRender.renderPlaceholders(html, sample);
      res.json({
        ok: true,
        message: "Sandbox render complete.",
        html: rendered,
        preview_html: templateRender.wrapPreviewDocument(
          templateRender.highlightPlaceholders(rendered),
          { watermark: true, title: "Sandbox" }
        ),
        sample_data: sample
      });
    })
  );

  app.patch(
    "/api/templates/:id/activate",
    auth,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      const row = await docTpl.activateTemplate(id, req.user?.id);
      templateRender.invalidateTemplateCache(row.module_key, row.template_type);
      await templateRender.invalidateTemplatePreviewCache(id);
      res.json({ row, message: "Template activated." });
    })
  );

  app.post(
    "/api/templates/:id/rollback",
    auth,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      const versionHistoryId = Number(req.body?.version_history_id || req.body?.versionHistoryId || 0);
      if (!versionHistoryId) return res.status(400).json({ error: "version_history_id is required." });
      const row = await docTpl.rollbackTemplate(id, versionHistoryId, req.user?.id);
      templateRender.invalidateTemplateCache(row.module_key, row.template_type);
      await templateRender.invalidateTemplatePreviewCache(id);
      res.json({ row, message: "Template rolled back and activated." });
    })
  );
}

module.exports = { mountDocumentTemplatesHub, REV };
