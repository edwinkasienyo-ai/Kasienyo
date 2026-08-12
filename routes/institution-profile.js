"use strict";

const path = require("path");
const fs = require("fs");
const multer = require("multer");
const { ROLES, PERMISSIONS } = require("../src/config/constants");
const profileSvc = require("../src/services/institutionProfileService");
const { validateUploadedFiles } = require("../src/middleware/validateUploadedFiles");
const { IMAGE_MIME, DOCUMENT_MIME } = require("../src/services/uploadValidationService");
const { registerUploadRecord } = require("../src/services/uploadRegistryService");

const REV = "rev168-v1";

function mountInstitutionProfileRoutes(app, deps = {}) {
  const {
    auth,
    asyncHandler,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  } = deps;

  const base = "/api/institutions/profile";
  const uploadsRoot = path.join(__dirname, "..", "public", "uploads", "institution-profile");

  const storage = multer.diskStorage({
    destination: (req, _, cb) => {
      const institutionId = Number(req.user?.institution_id || req.body?.institution_id || 0);
      const dir = path.join(uploadsRoot, String(institutionId || "global"));
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase() || ".bin";
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    }
  });

  const upload = multer({
    storage,
    limits: { fileSize: 12 * 1024 * 1024 }
  });

  async function resolveInstitutionId(req) {
    if (resolvePlatformServiceInstitutionScope) {
      return resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
    }
    return Number(req.user?.institution_id || 0) || null;
  }

  function profileRoles(req, res) {
    const allowed = new Set([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.SYSTEM_ADMINISTRATOR
    ]);
    const role = String(req.user?.role || "").toUpperCase();
    if (!allowed.has(role) && !role.includes("HEAD_OF_INSTITUTION")) {
      res.status(403).json({ error: "Insufficient role for institution profile.", rev: REV });
      return false;
    }
    return true;
  }

  app.get(
    base,
    auth,
    asyncHandler(async (req, res) => {
      if (!profileRoles(req, res)) return;
      const institutionId = await resolveInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "institution_id required.", rev: REV });
      const profile = await profileSvc.getInstitutionProfile(query, institutionId);
      if (!profile) return res.status(404).json({ error: "Institution not found.", rev: REV });
      res.json({ ...profile, rev: REV });
    })
  );

  app.patch(
    base,
    auth,
    asyncHandler(async (req, res) => {
      if (!profileRoles(req, res)) return;
      const institutionId = await resolveInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "institution_id required.", rev: REV });
      const saved = await profileSvc.saveInstitutionProfile(query, institutionId, req.body || {});
      if (saved?.error) return res.status(saved.status || 400).json({ error: saved.error, rev: REV });
      if (auditLog) {
        await auditLog(req.user, "INSTITUTION_PROFILE_UPDATED", "institutions", institutionId, req.body || {});
      }
      res.json({ message: "Institution profile saved.", profile: saved, rev: REV });
    })
  );

  app.post(
    `${base}/logo`,
    auth,
    upload.single("logo"),
    validateUploadedFiles({ allowedMime: IMAGE_MIME, maxBytes: 12 * 1024 * 1024 }),
    asyncHandler(async (req, res) => {
      if (!profileRoles(req, res)) return;
      const institutionId = await resolveInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "institution_id required.", rev: REV });
      if (!req.file) return res.status(400).json({ error: "logo file required.", rev: REV });
      const imgSvc = require("../src/services/imageProcessingService");
      let rel;
      const destDir = path.dirname(req.file.path);
      const baseName = path.basename(req.file.filename, path.extname(req.file.filename));
      if (imgSvc.isProcessableImage(req.file.mimetype, req.file.originalname)) {
        const variants = await imgSvc.processUploadedImage(req.file.path, destDir, baseName);
        rel = `/uploads/institution-profile/${institutionId}/${path.basename(variants.medium)}`;
      } else {
        rel = `/uploads/institution-profile/${institutionId}/${req.file.filename}`;
      }
      const saved = await profileSvc.saveInstitutionProfile(query, institutionId, { logo_file_path: rel });
      res.json({ message: "Logo uploaded.", logo_file_path: rel, profile: saved, rev: REV });
    })
  );

  app.post(
    `${base}/learners/parse-document`,
    auth,
    upload.single("document"),
    validateUploadedFiles({
      allowedMime: DOCUMENT_MIME,
      undetectedMime: "text/plain",
      maxBytes: 12 * 1024 * 1024
    }),
    asyncHandler(async (req, res) => {
      if (!profileRoles(req, res)) return;
      const institutionId = await resolveInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "institution_id required.", rev: REV });
      if (!req.file) return res.status(400).json({ error: "document file required.", rev: REV });
      const parsed = await profileSvc.parseLearnerDocument(
        req.file.path,
        req.file.originalname,
        { default_grade: req.body?.default_grade || req.body?.grade || "" }
      );
      res.json({ ...parsed, rev: REV });
    })
  );

  app.post(
    `${base}/learners/import-rows`,
    auth,
    asyncHandler(async (req, res) => {
      if (!profileRoles(req, res)) return;
      const institutionId = await resolveInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "institution_id required.", rev: REV });
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (!rows.length) return res.status(400).json({ error: "rows array required.", rev: REV });
      const result = await profileSvc.importLearnerRows(query, institutionId, rows, req.user?.id);
      res.json({ ...result, message: `Imported ${result.created} learner(s).`, rev: REV });
    })
  );
}

module.exports = { mountInstitutionProfileRoutes };
