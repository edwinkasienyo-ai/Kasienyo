"use strict";

const path = require("path");
const fs = require("fs");
const multer = require("multer");
const { validateUploadedFiles } = require("../src/middleware/validateUploadedFiles");
const { DOCUMENT_MIME } = require("../src/services/uploadValidationService");
const { registerUploadRecord } = require("../src/services/uploadRegistryService");

function cleanValue(v) {
  return v == null ? "" : String(v).trim();
}

function resolveContentModuleKeys(MODULE_KEYS) {
  return [MODULE_KEYS.CURRICULUM_MANAGEMENT, "content-management"];
}

function userHasContentModuleAccess(deps, user) {
  const keys = resolveContentModuleKeys(deps.MODULE_KEYS);
  return Promise.all(keys.map((key) => deps.hasModuleAccess(user, key))).then((results) =>
    results.some(Boolean)
  );
}

function mountContentManagementRoutes(app, deps) {
  const {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    hasModuleAccess,
    uploadsPath
  } = deps;

  const contentAccessGuard = asyncHandler(async (req, res, next) => {
    const allowed = await userHasContentModuleAccess({ ...deps, hasModuleAccess }, req.user);
    if (!allowed) {
      return res.status(403).json({ error: "Missing permission for this module." });
    }
    return next();
  });

  const storage = multer.diskStorage({
    destination: (_, __, cb) => cb(null, uploadsPath),
    filename: (_, file, cb) => cb(null, `cms-${Date.now()}-${file.originalname}`)
  });
  const cmsUpload = multer({ storage });

  app.get(
    "/api/content-management/list",
    auth,
    contentAccessGuard,
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      const rows = institutionId
        ? await query(
            `SELECT id, institution_id, grade, subject, strand, sub_strand, term,
                    file_path, file_name, version, status, created_at, updated_at
             FROM curriculum_content
             WHERE institution_id = ? OR institution_id IS NULL
             ORDER BY updated_at DESC, id DESC
             LIMIT 500`,
            [institutionId]
          )
        : await query(
            `SELECT id, institution_id, grade, subject, strand, sub_strand, term,
                    file_path, file_name, version, status, created_at, updated_at
             FROM curriculum_content
             ORDER BY updated_at DESC, id DESC
             LIMIT 500`
          );
      res.json({ rows });
    })
  );

  app.post(
    "/api/content-management/upload",
    auth,
    contentAccessGuard,
    enforcePermission(PERMISSIONS.CREATE),
    (req, res, next) => {
      cmsUpload.single("file")(req, res, (err) => {
        if (err) return res.status(400).json({ error: err.message || "Upload failed." });
        return next();
      });
    },
    validateUploadedFiles({
      allowedMime: DOCUMENT_MIME,
      undetectedMime: "text/plain",
      maxBytes: Number(process.env.CMS_UPLOAD_MAX_BYTES || 10 * 1024 * 1024)
    }),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      const grade = cleanValue(req.body?.grade);
      const subject = cleanValue(req.body?.subject);
      if (!grade || !subject) {
        return res.status(400).json({ error: "Grade and subject are required." });
      }
      const filePath = req.file ? `/uploads/${req.file.filename}` : "";
      const fileName = req.file ? cleanValue(req.file.originalname) : "";
      const result = await query(
        `INSERT INTO curriculum_content
          (institution_id, grade, subject, strand, sub_strand, term, file_path, file_name, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
        [
          institutionId || null,
          grade,
          subject,
          cleanValue(req.body?.strand),
          cleanValue(req.body?.sub_strand),
          cleanValue(req.body?.term),
          filePath,
          fileName,
          Number(req.user?.id || 0) || null
        ]
      );
      await auditLog(req.user, "CREATE", "curriculum_content", result.insertId, {
        grade,
        subject,
        module: "content-management"
      });
      res.status(201).json({
        id: result.insertId,
        message: fileName ? "File uploaded successfully." : "Record saved without file."
      });
    })
  );

  app.patch(
    "/api/content-management/:id/publish",
    auth,
    contentAccessGuard,
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      if (!id) return res.status(400).json({ error: "Invalid record id." });
      const institutionId = Number(req.user?.institution_id || 0);
      const rows = await query(
        `SELECT id, institution_id FROM curriculum_content WHERE id = ? LIMIT 1`,
        [id]
      );
      if (!rows.length) return res.status(404).json({ error: "Record not found." });
      const row = rows[0];
      if (institutionId && row.institution_id && Number(row.institution_id) !== institutionId) {
        return res.status(403).json({ error: "Record is outside your institution scope." });
      }
      await query(`UPDATE curriculum_content SET status = 'published', updated_at = NOW() WHERE id = ?`, [id]);
      await auditLog(req.user, "UPDATE", "curriculum_content", id, {
        status: "published",
        module: "content-management"
      });
      res.json({ message: "Published.", id });
    })
  );

  app.patch(
    "/api/content-management/:id/draft",
    auth,
    contentAccessGuard,
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      if (!id) return res.status(400).json({ error: "Invalid record id." });
      const institutionId = Number(req.user?.institution_id || 0);
      const rows = await query(
        `SELECT id, institution_id FROM curriculum_content WHERE id = ? LIMIT 1`,
        [id]
      );
      if (!rows.length) return res.status(404).json({ error: "Record not found." });
      const row = rows[0];
      if (institutionId && row.institution_id && Number(row.institution_id) !== institutionId) {
        return res.status(403).json({ error: "Record is outside your institution scope." });
      }
      await query(`UPDATE curriculum_content SET status = 'draft', updated_at = NOW() WHERE id = ?`, [id]);
      res.json({ message: "Moved to draft.", id });
    })
  );
}

module.exports = { mountContentManagementRoutes };
