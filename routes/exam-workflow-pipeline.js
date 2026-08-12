/**
 * IMIS Exam Workflow Pipeline routes (Rev 344)
 */
const fs = require("fs");
const path = require("path");
const { buildExamEntryWindowOpenedBroadcastEmail } = require("../src/services/emailTemplateService");

function clientIp(req) {
  const xf = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xf || req.ip || req.socket?.remoteAddress || "";
}

function meritScopeFromQuery(req) {
  const grade = req.query.grade || req.body?.grade || "";
  const stream = req.query.stream || req.body?.stream || "";
  if (stream && stream !== "All") return { level: "stream", grade, stream, section: "general" };
  if (grade && grade !== "All") return { level: "grade", grade, stream: null, section: "general" };
  return { level: "institution", grade: null, stream: null, section: "general" };
}

function meritReportOptions(req, extra = {}) {
  return {
    exam_type: req.query.exam_type || req.body?.exam_type || "End Term",
    term: req.query.term || req.body?.term || "Term 1",
    academic_year: req.query.academic_year || req.body?.academic_year || "2026/2027",
    batch_number: req.query.batch_number || req.body?.batch_number || "",
    fresh: req.query.fresh === "1" || req.query.fresh === "true" || req.body?.fresh === true,
    grade: req.query.grade || req.body?.grade || "",
    stream: req.query.stream || req.body?.stream || "",
    search: req.query.search || req.body?.search || "",
    institution_view: extra.institution_view !== undefined
      ? extra.institution_view
      : !["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"].includes(
        String(req.user?.role || "").toUpperCase().replace(/[\s-]+/g, "_")
      ),
    ip: clientIp(req),
    user: {
      id: req.user?.id,
      full_name: req.user?.full_name || req.user?.name,
      username: req.user?.username,
      role: req.user?.role
    },
    scope: extra.scope || meritScopeFromQuery(req),
    ...extra
  };
}

const { ensureExamPhaseTables } = require("../src/services/examPhaseTablesService");
const wfSvc = require("../src/services/examWorkflowPipelineService");
const { buildInstitutionMeritReport, persistMeritDocumentSerial } = require("../src/services/institutionMeritReportService");
const { buildQrDataUrlForVerifyUrl } = require("../src/services/meritDocumentSerialService");
const { generate: generateMeritList } = require("../src/services/meritListService");
const { buildLearnerExamScript } = require("../src/services/institutionExamScriptService");
const legacyBatchSvc = require("../src/services/legacyExamBatchService");
const paperSvc = require("../src/services/examPaperGenerationService");
const { requireExamRole, normalizeExamRole } = require("../src/utils/examRouteRoleGuard");
const { verifyPassword } = require("../src/utils/password");
const { generateOtpCode, buildOtpExpiry, sendOtp, otpConsoleChannelAllowed } = require("../src/services/otpService");
const { v4: uuidv4 } = require("uuid");
const { createRateLimiter } = require("../src/middleware/rateLimitRedis");
const { createExamTenantGate } = require("../src/middleware/examTenantGate");
const marksEntrySuspension = require("../src/services/marksEntrySuspensionService");
const multer = require("multer");
const ocrMarksSvc = require("../src/services/ocr/ocrMarksUploadService");
const { validateUploadedFiles } = require("../src/middleware/validateUploadedFiles");
const { OCR_UPLOAD_MIME } = require("../src/services/uploadValidationService");
const paths = require("../config/paths");

paths.ensureEnterpriseLayout();
const ocrUploadTempDir = path.join(paths.resolveStorageRoot(), "temp", "ocr-uploads");
if (!fs.existsSync(ocrUploadTempDir)) {
  fs.mkdirSync(ocrUploadTempDir, { recursive: true });
}

const ocrUpload = multer({
  storage: multer.diskStorage({
    destination: (_, __, cb) => cb(null, ocrUploadTempDir),
    filename: (_, file, cb) => cb(null, `${Date.now()}-${String(file.originalname || "upload").replace(/[^a-zA-Z0-9._-]/g, "_")}`)
  }),
  limits: { fileSize: 15 * 1024 * 1024 }
});

const marksSaveRateLimit = createRateLimiter({
  bucket: "exam-marks-save",
  maxRequests: 120,
  windowMs: 60 * 1000,
  skip: (req) => {
    const role = String(req.user?.role || "").toUpperCase().replace(/[\s-]+/g, "_");
    return ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "SYSTEM_ADMINISTRATOR"].includes(role);
  }
});

const REV = "rev549-v1";

function requireRole(req, res, minLevel) {
  return requireExamRole(req, res, minLevel, REV);
}

function cleanValue(v) {
  return v == null ? "" : String(v).trim();
}

function marksTrailMetaFromReq(req) {
  const body = req.body || {};
  return {
    ip: req.ip || req.headers["x-forwarded-for"] || "",
    userAgent: req.headers["user-agent"] || "",
    userId: req.user?.id,
    userName: req.user?.full_name || req.user?.name,
    userEmail: req.user?.email || req.user?.user_email || "",
    userRole: req.user?.role,
    user: req.user,
    idempotencyKey: cleanValue(body.idempotency_key || body.idempotencyKey || req.headers["x-idempotency-key"] || "")
  };
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || 0) || null;
}

async function requireInstitutionScope(deps, req, res) {
  const institutionId = await resolveInstitution(deps, req);
  if (!institutionId) {
    res.status(400).json({ error: "Institution scope required.", rev: REV });
    return null;
  }
  return institutionId;
}

function rejectServiceError(res, result) {
  if (!result?.error) return false;
  const code = Number(result.status);
  res.status(Number.isFinite(code) && code >= 400 ? code : 400).json({ error: result.error, rev: REV });
  return true;
}

async function rejectMarksEntrySuspended(req, res, query, institutionId) {
  const userId = Number(req.user?.id || 0);
  if (!userId || !institutionId) return false;
  const suspended = await marksEntrySuspension.isMarksEntrySuspended(query, userId, institutionId);
  if (!suspended) return false;
  res.status(403).json({
    error: marksEntrySuspension.MARKS_ENTRY_SUSPENSION_USER_MESSAGE,
    marks_entry_suspended: true,
    marks_entry_suspension_message: marksEntrySuspension.MARKS_ENTRY_SUSPENSION_USER_MESSAGE,
    rev: REV
  });
  return true;
}

const SECURE_DELETE_ROLES = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "DEPUTY_PRINCIPAL"
]);

const MERIT_SYNC_ROLES = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "DEPUTY_PRINCIPAL",
  "DIRECTOR_OF_STUDIES",
  "EXAMINATION_OFFICER",
  "ADMIN"
]);

function canMeritSyncRole(role) {
  return MERIT_SYNC_ROLES.has(normalizeExamRole(role));
}

function canSecureDelete(role) {
  return SECURE_DELETE_ROLES.has(normalizeExamRole(role));
}

async function verifySecureDeleteOtp(query, identity, otpCode) {
  if (!identity || !otpCode) return { ok: false, error: "OTP identity and code are required." };
  const sessions = await query(
    `SELECT id FROM otp_sessions
     WHERE identity_value = ? AND otp_code = ? AND is_used = 0 AND expires_at > NOW()
     ORDER BY id DESC LIMIT 1`,
    [identity, otpCode]
  );
  if (!sessions.length) return { ok: false, error: "Invalid or expired OTP.", status: 401 };
  await query("UPDATE otp_sessions SET is_used = 1 WHERE id = ?", [sessions[0].id]);
  return { ok: true };
}

async function validateSecureDeleteBody(query, user, body) {
  const deletionReason = cleanValue(body?.deletion_reason || "");
  const passwordConfirm = cleanValue(body?.password_confirm || "");
  const otpCode = cleanValue(body?.otp_code || "");
  const otpIdentity = cleanValue(body?.otp_identity || "");
  const ackText = cleanValue(body?.confirm_text || "").toUpperCase();
  if (!canSecureDelete(user?.role)) {
    return { error: "Not allowed. Only Principal/HOI, Deputy Principal/HOI, or Super System Developer may delete.", status: 403 };
  }
  if (!deletionReason || deletionReason.length < 6) {
    return { error: "deletion_reason is required (>= 6 chars).", status: 400 };
  }
  if (!passwordConfirm) return { error: "password_confirm is required.", status: 400 };
  if (ackText !== "DELETE") return { error: "confirm_text must be DELETE.", status: 400 };
  const actorInstitutionId = Number(user?.institution_id || 0);
  const actorRows = await query(
    actorInstitutionId
      ? "SELECT password_hash FROM users WHERE id = ? AND institution_id = ? LIMIT 1"
      : "SELECT password_hash FROM users WHERE id = ? LIMIT 1",
    actorInstitutionId ? [user.id, actorInstitutionId] : [user.id]
  );
  if (!actorRows.length) return { error: "Auth context missing.", status: 401 };
  const passwordOk = await verifyPassword(passwordConfirm, actorRows[0].password_hash);
  if (!passwordOk) return { error: "password_confirm is incorrect.", status: 401 };
  const otpCheck = await verifySecureDeleteOtp(query, otpIdentity, otpCode);
  if (!otpCheck.ok) return { error: otpCheck.error, status: otpCheck.status || 401 };
  return { ok: true, deletionReason };
}

function mountExamWorkflowPipelineRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const examTenantGate = createExamTenantGate({
    onViolation: auditLog
      ? async (req, detail) => {
          await auditLog(req.user, "TENANT_SCOPE_VIOLATION", "exam_workflow", null, {
            requested_institution_id: detail.requested,
            own_institution_id: detail.ownId,
            path: req.originalUrl || req.url
          });
        }
      : null
  });
  const guard = [auth, examTenantGate].filter(Boolean);
  const base = "/api/exam-engine/workflow";

  app.get(
    `${base}/curriculum-context`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const role = normalizeExamRole(req.user?.role);
      const ctxFilters = { ...req.query, userId: req.user?.id };
      const ctx = await wfSvc.getCurriculumContext(query, institutionId, req.query.grade, ctxFilters);
      if (ctx.error) {
        return res.status(ctx.status || 400).json({ ...ctx, rev: REV });
      }
      res.json({ ...ctx, rev: REV });
    })
  );

  app.post(
    `${base}/curriculum/sync`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const curriculumSvc = require("../src/services/examPlanningCurriculumService");
      const { seedJssCoreCurriculumForInstitution } = require("../src/services/jssCurriculumSeedService");
      await seedJssCoreCurriculumForInstitution(institutionId, { userId: req.user?.id }).catch(() => ({}));
      const sync = await curriculumSvc.syncSystemEntries(query, institutionId, req.user?.id).catch(() => ({ imported: 0 }));
      const catalog = await curriculumSvc.importCatalog(query, institutionId, req.user?.id, 1500).catch(() => ({ imported: 0 }));
      await curriculumSvc.backfillMissingLevelKeys(query, institutionId).catch(() => {});
      res.json({
        message: "Curriculum synced from system catalog.",
        sync,
        catalog,
        rev: REV
      });
    })
  );

  app.get(
    `${base}/mappings`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const items = await wfSvc.listMappings(query, institutionId, req.query);
      res.json({ items, rev: REV });
    })
  );

  app.post(
    `${base}/mappings`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.saveMapping(query, institutionId, req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      if (auditLog) await auditLog(req.user, "EXAM_WF_MAPPING_SAVE", "exam_assessment_mappings", result.id, result);
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.put(
    `${base}/mappings/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.saveMapping(query, institutionId, { ...req.body, id: req.params.id }, req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/mappings/:id/verify`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.verifyMapping(query, institutionId, Number(req.params.id), req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/mappings/:id/confirm`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "approve")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.confirmMapping(query, institutionId, Number(req.params.id), req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.delete(
    `${base}/mappings/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.deleteMapping(query, institutionId, Number(req.params.id), req.user?.id);
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/batches`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const items = await wfSvc.listBatches(query, institutionId, req.query);
      res.json({ items, rev: REV });
    })
  );

  app.get(
    `${base}/legacy-batches/preview`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      const previews = legacyBatchSvc.previewLegacyBatches({
        academic_year: cleanValue(req.query.academic_year) || "2026/2027",
        term: cleanValue(req.query.term) || "Term 2",
        exam_session: cleanValue(req.query.exam_session) || "Mid Term"
      });
      res.json({ items: previews, rev: REV });
    })
  );

  app.post(
    `${base}/legacy-batches/register`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "approve")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const body = req.body || {};
      const result = body.register_all
        ? await legacyBatchSvc.registerLegacyBatchSet(institutionId, body, req.user?.id)
        : await legacyBatchSvc.registerLegacyBatch(institutionId, body, req.user?.id);
      if (result.error) return res.status(result.status || 400).json({ error: result.error, rev: REV });
      if (auditLog) {
        await auditLog(req.user, "EXAM_LEGACY_BATCH_REGISTER", "exam_batch_numbers", result.id || 0, result);
      }
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/batches/ensure-sel`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const { ensureSelBatch } = require("../scripts/ensure-sel-batch-and-timetable");
      const batchId = await ensureSelBatch();
      const row = await wfSvc.getBatch(query, institutionId, batchId).catch(() => null);
      if (row && String(row.status || "") !== "active") {
        await wfSvc.activateBatch(query, institutionId, batchId, req.user?.id).catch(() => null);
      }
      res.json({ batch_id: batchId, batch_number: "26-27-02-ET-SEL-001", rev: REV });
    })
  );

  app.get(
    `${base}/batches/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batch = await wfSvc.getBatch(query, institutionId, Number(req.params.id));
      if (!batch) return res.status(404).json({ error: "Batch not found.", rev: REV });
      res.json({ batch, rev: REV });
    })
  );

  app.post(
    `${base}/mappings/:id/generate-batch`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "approve")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.generateBatchNumber(query, institutionId, Number(req.params.id), req.user?.id, req.body || {});
      if (rejectServiceError(res, result)) return;
      if (auditLog) await auditLog(req.user, "EXAM_WF_BATCH_GEN", "exam_batch_numbers", result.id, result);
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/streams`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const streams = await wfSvc.listStreamsForGrade(query, institutionId, cleanValue(req.query.grade || ""));
      res.json({ grade: cleanValue(req.query.grade || ""), streams, rev: REV });
    })
  );

  app.post(
    `${base}/batches/manual-generate`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.generateManualBatch(query, institutionId, req.body || {}, req.user?.id);
      if (rejectServiceError(res, result)) return;
      if (auditLog) await auditLog(req.user, "EXAM_WF_MANUAL_BATCH", "exam_batch_numbers", result.id, result);
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.put(
    `${base}/batches/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.updateBatch(query, institutionId, Number(req.params.id), req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/batches/:id/archive`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.archiveBatch(query, institutionId, Number(req.params.id));
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/batches/:id/restore`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.restoreBatch(query, institutionId, Number(req.params.id));
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/batches/:id/activate`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.activateBatch(query, institutionId, Number(req.params.id));
      res.json({ ...result, rev: REV, message: "Batch activated for Marks Entry, Moderation, and Provisional Merit List." });
    })
  );

  app.post(
    `${base}/batches/:id/deactivate`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.deactivateBatch(query, institutionId, Number(req.params.id));
      res.json({ ...result, rev: REV, message: "Batch deactivated for Marks Entry, Moderation, and Provisional Merit List." });
    })
  );

  app.delete(
    `${base}/batches/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const deletedByRole = deps.normalizeRole
        ? deps.normalizeRole(req.user?.role || "")
        : normalizeExamRole(req.user?.role);
      if (!["SUPER_SYSTEM_DEVELOPER", "HEAD_OF_INSTITUTION", "HEAD_OF_INSTITUTION_2"].includes(deletedByRole)) {
        return res.status(403).json({ error: "Only Super System Developer, Principal/HOI, or HOI 2 can delete batch numbers.", rev: REV });
      }
      const force = cleanValue(req.query.force) === "1" || Boolean(req.body?.force);
      const archiveOpts =
        deps.archiveRecycleBinItem && deletedByRole !== (deps.ROLES?.SUPER_SYSTEM_DEVELOPER || "SUPER_SYSTEM_DEVELOPER")
          ? {
              archiveFn: deps.archiveRecycleBinItem,
              deletedByUserId: Number(req.user?.id || 0) || null,
              deletedByRole,
              recycleContext: deps.buildRecycleContextFromRequest
                ? deps.buildRecycleContextFromRequest(req, { entity_type: "exam_batch_numbers" })
                : null
            }
          : null;
      const result = await wfSvc.deleteBatch(query, institutionId, Number(req.params.id), {
        ...(archiveOpts || {}),
        force
      });
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/timetables`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = req.query.batch_id ? Number(req.query.batch_id) : null;
      const staffName = req.query.staff_name || null;
      const batchNumber = req.query.batch_number || null;
      const items = await wfSvc.listTimetables(query, institutionId, batchId, { staff_name: staffName, batch_number: batchNumber });
      res.json({ items, rev: REV });
    })
  );

  app.post(
    `${base}/timetables`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.saveTimetable(query, institutionId, req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/timetables/ai-auto-generate`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.autoGenerateExamTimetable(query, institutionId, req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.delete(
    `${base}/timetables/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.deleteTimetable(query, institutionId, Number(req.params.id));
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/timetables/:id/download`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      let generateTimetableDocuments;
      try {
        ({ generateTimetableDocuments } = require("../src/services/examTimetableDocumentService"));
      } catch (err) {
        const missing = err.code === "MODULE_NOT_FOUND" || /Cannot find module/i.test(String(err.message || ""));
        if (missing) {
          return res.status(503).json({
            error: "Timetable document export is temporarily unavailable (docx module missing on server). Use Print from the browser.",
            code: "DOCX_MODULE_MISSING",
            rev: REV
          });
        }
        throw err;
      }
      const result = await generateTimetableDocuments(query, institutionId, {
        timetable_id: Number(req.params.id),
        grade: req.body?.grade || req.query?.grade || "",
        user: req.user,
        ip: clientIp(req)
      });
      if (result.error) return res.status(result.status || 400).json({ error: result.error, rev: REV });
      res.json({
        filename: result.filename,
        docx_filename: result.docx_filename,
        pdf_filename: result.pdf_filename,
        docx_base64: result.docx_buffer.toString("base64"),
        pdf_base64: result.pdf_buffer.toString("base64"),
        serial_no: result.serial_no,
        verify_url: result.verify_url,
        qr_data_url: result.qr_data_url,
        rev: REV
      });
    })
  );

  app.post(
    `${base}/timetables/export-document`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const scheduleJson = req.body?.schedule_json;
      if (!scheduleJson?.slots?.length) {
        return res.status(400).json({ error: "schedule_json.slots required.", rev: REV });
      }
      let generateTimetableDocuments;
      try {
        ({ generateTimetableDocuments } = require("../src/services/examTimetableDocumentService"));
      } catch (err) {
        const missing = err.code === "MODULE_NOT_FOUND" || /Cannot find module/i.test(String(err.message || ""));
        if (missing) {
          return res.status(503).json({
            error: "Timetable document export is temporarily unavailable (docx module missing on server). Use Print from the browser.",
            code: "DOCX_MODULE_MISSING",
            rev: REV
          });
        }
        throw err;
      }
      const result = await generateTimetableDocuments(query, institutionId, {
        schedule_json: scheduleJson,
        batch_id: req.body?.batch_id || null,
        batch_number: req.body?.batch_number || "",
        grade: req.body?.grade || req.query?.grade || "",
        user: req.user,
        ip: clientIp(req)
      });
      if (result.error) return res.status(result.status || 400).json({ error: result.error, rev: REV });
      res.json({
        filename: result.filename,
        docx_filename: result.docx_filename,
        pdf_filename: result.pdf_filename,
        docx_base64: result.docx_buffer.toString("base64"),
        pdf_base64: result.pdf_buffer.toString("base64"),
        serial_no: result.serial_no,
        verify_url: result.verify_url,
        qr_data_url: result.qr_data_url,
        rev: REV
      });
    })
  );

  app.get(
    `${base}/room-seating`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = req.query.batch_id ? Number(req.query.batch_id) : null;
      const items = await wfSvc.listRoomSeating(query, institutionId, batchId);
      res.json({ items, rev: REV });
    })
  );

  app.post(
    `${base}/room-seating`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.saveRoomSeating(query, institutionId, req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/marking-auth`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = req.query.batch_id ? Number(req.query.batch_id) : null;
      const items = await wfSvc.listMarkingAuth(query, institutionId, batchId);
      res.json({ items, rev: REV });
    })
  );

  app.post(
    `${base}/marking-auth`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.saveMarkingAuth(query, institutionId, req.body, req.user?.id);
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.delete(
    `${base}/marking-auth/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.deleteMarkingAuth(query, institutionId, Number(req.params.id));
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/entry-auth`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = req.query.batch_id ? Number(req.query.batch_id) : null;
      const skipCache = req.query.fresh === "1" || req.query.fresh === "true" || Boolean(req.query._);
      let items = await wfSvc.listEntryAuth(query, institutionId, batchId, { skipCache });
      const userId = Number(req.user?.id || 0);
      const isAdmin = await wfSvc.userIsMarksEntryAdmin(query, userId, req.user?.role, institutionId);
      if (!isAdmin && userId > 0) {
        const userRows = await query(
          `SELECT full_name FROM users WHERE id = ? AND institution_id = ? LIMIT 1`,
          [userId, institutionId]
        ).catch(() => []);
        const userName = String(userRows[0]?.full_name || "").trim().toLowerCase();
        items = wfSvc.filterAuthsForUser(items, userId, userName);
      }
      res.json({ items, rev: REV });
    })
  );

  app.post(
    `${base}/entry-auth`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.saveEntryAuth(query, institutionId, req.body, req.user?.id);
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/entry-auth/bulk`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.saveEntryAuthBulk(query, institutionId, req.body, req.user?.id);
      if (result.error) return res.status(result.status || 400).json({ error: result.error, rev: REV });
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.delete(
    `${base}/entry-auth/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.deleteEntryAuth(query, institutionId, Number(req.params.id));
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/teachers`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const grouped = await wfSvc.listWorkflowTeachersGrouped(query, institutionId);
      res.json({ ...grouped, rev: REV });
    })
  );

  app.get(
    `${base}/teachers/enriched`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const grouped = await wfSvc.listWorkflowTeachersEnriched(query, institutionId);
      res.json({ ...grouped, rev: REV });
    })
  );

  app.get(
    [`${base}/marking-auth/check`, `${base}/entry-auth/check`],
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.checkMarksEntryAuth(
        query, institutionId, req.user?.id,
        Number(req.query.batch_id || 0),
        req.query.grade, req.query.stream, req.query.learning_area,
        req.user?.role
      );
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/registration/open`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.openWindow(query, institutionId, Number(req.body.batch_id), req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/registration/close`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.closeWindow(query, institutionId, Number(req.body.batch_id), req.user?.id);
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/registration/extend`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.extendWindow(query, institutionId, Number(req.body.batch_id), req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/registration/open-windows`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const rows = await query(
        `SELECT w.*, b.batch_number, b.grade, b.academic_year, b.term
         FROM exam_registration_windows w
         JOIN exam_batch_numbers b ON b.id = w.batch_id AND b.institution_id = w.institution_id
         WHERE w.institution_id = ? AND w.window_status = 'Open'
         ORDER BY w.window_start DESC LIMIT 20`,
        [institutionId]
      ).catch(() => []);
      res.json({ items: rows, rev: REV });
    })
  );

  app.get(
    `${base}/learners`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const grade = cleanValue(req.query.grade);
      const stream = cleanValue(req.query.stream);
      const limit = Math.min(Math.max(Number(req.query.limit) || 5000, 1), 5000);
      const offset = Math.max(Number(req.query.offset) || 0, 0);
      const result = await wfSvc.fetchLearnersForUserScope(
        query,
        institutionId,
        req.user?.id,
        grade,
        stream,
        { limit, offset }
      );
      const rows = result.items || [];
      res.json({
        items: rows.map((r) => ({
          id: r.id,
          learner_id: r.id,
          full_name: r.full_name,
          learner_name: r.full_name,
          admission_number: r.admission_number,
          grade: r.grade || r.form_name,
          stream: r.stream
        })),
        total: Number(result.total || rows.length),
        limit,
        offset,
        rev: REV
      });
    })
  );

  app.get(
    `${base}/learners/register-enrollment`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const summary = await wfSvc.fetchLearnersRegisterEnrollment(query, institutionId);
      res.json({ ...summary, rev: REV });
    })
  );

  app.get(
    `${base}/registration/active-banner`,
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      res.json({ items: [], rev: REV });
    })
  );

  app.post(
    `${base}/entry-auth/notify`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const result = await wfSvc.notifyEntryAuthUsers(query, institutionId, req.body?.batch_id, {
        resend: Boolean(req.body?.resend),
        staff_names: Array.isArray(req.body?.staff_names) ? req.body.staff_names : undefined,
        entry_start: req.body?.entry_start || req.body?.entryStart || null,
        entry_end: req.body?.entry_end || req.body?.entryEnd || null
      });
      if (result.error) return res.status(result.status || 400).json({ error: result.error, rev: REV });
      if (auditLog) {
        await auditLog(req.user, "EXAM_WF_ENTRY_AUTH_NOTIFY", "exam_entry_authorizations", req.body?.batch_id, result);
      }
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/entry-auth/broadcast-window-open`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const batchId = Number(req.body?.batch_id || 0);
      if (!batchId) return res.status(400).json({ error: "batch_id required.", rev: REV });
      const runOpts = {
        resend: Boolean(req.body?.resend),
        entry_start: req.body?.entry_start || req.body?.entryStart || null,
        entry_end: req.body?.entry_end || req.body?.entryEnd || null,
        include_auth_staff: req.body?.include_auth_staff !== false
      };
      const result = await wfSvc.deliverEntryWindowOpenedBroadcast(query, institutionId, batchId, runOpts);
      if (auditLog) {
        await auditLog(req.user, "EXAM_WF_ENTRY_WINDOW_BROADCAST", "exam_entry_authorizations", batchId, result);
      }
      res.json({
        ...result,
        sample_subject: result?.sample?.subject || null,
        sample_text: result?.sample?.text || null,
        rev: REV
      });
    })
  );

  app.get(
    `${base}/entry-auth/active-banner`,
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.json({ items: [], rev: REV });
      const items = await wfSvc.listOpenEntryBanners(query, institutionId);
      const saved = await wfSvc.listSavedEntryBanners(query, institutionId);
      res.json({ items, saved, rev: REV });
    })
  );

  app.post(
    `${base}/entry-auth/dates`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const result = await wfSvc.saveEntryAuthBatchDates(
        query,
        institutionId,
        req.body?.batch_id,
        req.body?.entry_start || req.body?.entryStart,
        req.body?.entry_end || req.body?.entryEnd,
        {
          notify_window: req.body?.notify_window === true || req.body?.notifyWindow === true || req.body?.open_window === true,
          open_window: req.body?.open_window === true || req.body?.openWindow === true,
          close_window: req.body?.close_window === true || req.body?.closeWindow === true,
          resend: Boolean(req.body?.resend)
        }
      );
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/marks-entry/window/leadership-reminder`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const batchId = Number(req.body?.batch_id || 0);
      if (!batchId) return res.status(400).json({ error: "batch_id required.", rev: REV });
      const result = await wfSvc.deliverMarksEntryWindowLeadershipReminder(query, institutionId, batchId, {
        action: req.body?.action || "open",
        entry_start: req.body?.entry_start || req.body?.entryStart || null,
        entry_end: req.body?.entry_end || req.body?.entryEnd || null,
        preview_only: req.body?.preview_only === true || req.body?.previewOnly === true,
        custom_text: req.body?.custom_text || req.body?.customText || null,
        custom_subject: req.body?.custom_subject || req.body?.customSubject || null,
        recipient_emails: Array.isArray(req.body?.recipient_emails)
          ? req.body.recipient_emails
          : (Array.isArray(req.body?.recipientEmails) ? req.body.recipientEmails : null)
      });
      res.json({ ...result, rev: REV });
    })
  );

  app.delete(
    `${base}/registration/windows/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const deletedByRole = deps.normalizeRole
        ? deps.normalizeRole(req.user?.role || "")
        : normalizeExamRole(req.user?.role);
      if (!["SUPER_SYSTEM_DEVELOPER", "HEAD_OF_INSTITUTION_2"].includes(deletedByRole)) {
        return res.status(403).json({ error: "Only Super System Developer or HOI 2 can delete session setup records.", rev: REV });
      }
      const result = await wfSvc.deleteRegistrationWindow(query, institutionId, Number(req.params.id));
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/registration/windows`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const items = await wfSvc.listRegistrationWindows(query, institutionId);
      res.json({ items, rev: REV });
    })
  );

  app.get(
    `${base}/registration/window`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      if (!batchId) return res.status(400).json({ error: "batch_id required.", rev: REV });
      const result = await wfSvc.getRegistrationWindow(query, institutionId, batchId);
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/mapped-exams`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      if (!batchId) return res.status(400).json({ error: "batch_id required.", rev: REV });
      const result = await wfSvc.listMappedExams(query, institutionId, batchId);
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/generation/generate`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.queueExamGeneration(query, institutionId, req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/generation/generate-all`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.queueExamGenerationAll(query, institutionId, req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/generation/papers`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      if (!batchId) return res.status(400).json({ error: "batch_id required.", rev: REV });
      const result = await paperSvc.listGeneratedPapers(query, institutionId, batchId);
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/generation/:id/pdf`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const paper = await paperSvc.getGeneratedPaper(query, institutionId, Number(req.params.id));
      if (rejectServiceError(res, paper)) return;
      const abs = path.join(__dirname, "..", paper.pdf_path || "");
      if (!paper.pdf_path || !fs.existsSync(abs)) {
        return res.status(404).json({ error: "PDF file not found.", rev: REV });
      }
      const fname = `${paper.exam_code || "exam-paper"}.pdf`.replace(/[^\w.-]+/g, "_");
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
      fs.createReadStream(abs).pipe(res);
    })
  );

  app.get(
    `${base}/generation/:id/zip`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const paper = await paperSvc.getGeneratedPaper(query, institutionId, Number(req.params.id));
      if (rejectServiceError(res, paper)) return;
      const abs = path.join(__dirname, "..", paper.zip_path || "");
      if (!paper.zip_path || !fs.existsSync(abs)) {
        return res.status(404).json({ error: "ZIP file not found.", rev: REV });
      }
      const fname = `${paper.exam_code || "exam-paper"}.zip`.replace(/[^\w.-]+/g, "_");
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
      fs.createReadStream(abs).pipe(res);
    })
  );

  app.get(
    `${base}/generation/:id/print`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const paper = await paperSvc.getGeneratedPaper(query, institutionId, Number(req.params.id));
      if (rejectServiceError(res, paper)) return;
      if (!paper.html_preview) {
        return res.status(404).send("Print preview not available.");
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(paper.html_preview);
    })
  );

  app.post(
    `${base}/registration/register`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.registerLearners(query, institutionId, req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/nominal-roll`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = req.query.batch_id ? Number(req.query.batch_id) : null;
      const items = await wfSvc.listNominalRoll(query, institutionId, batchId, req.query);
      res.json({ items, rev: REV });
    })
  );

  app.get(
    `${base}/nominal-roll/export/pdf`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) {
        return res.status(400).json({ error: "Institution scope required.", rev: REV });
      }
      const payload = await wfSvc.buildNominalRollPdfExport(query, institutionId, {
        batchId: req.query.batch_id,
        grade: req.query.grade,
        stream: req.query.stream,
        academicYear: req.query.academic_year || req.query.academicYear,
        term: req.query.term
      });
      if (payload.error) {
        return res.status(payload.status || 400).json({ error: payload.error, rev: REV });
      }
      const { sendAdmissionRegisterPdf, formatPrintTimestamp } = require("../src/services/exportService");
      const printMeta = {
        printed_by: cleanValue(req.user?.full_name || req.user?.username || "User"),
        printed_at: formatPrintTimestamp()
      };
      return sendAdmissionRegisterPdf(
        res,
        payload.documentTitle,
        payload.sections,
        payload.headerMeta,
        printMeta,
        { fileBaseName: payload.fileBaseName }
      );
    })
  );

  app.delete(
    `${base}/nominal-roll/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.removeNominalRollLearner(query, institutionId, Number(req.params.id), req.user?.id);
      if (rejectServiceError(res, result)) return;
      if (auditLog) await auditLog(req.user, "EXAM_WF_NOMINAL_REMOVE", "exam_candidate_registrations", result.id, result);
      res.json({ ...result, rev: REV });
    })
  );

  app.patch(
    `${base}/nominal-roll/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.updateNominalRollLearner(query, institutionId, Number(req.params.id), req.body || {}, req.user?.id);
      if (rejectServiceError(res, result)) return;
      if (auditLog) await auditLog(req.user, "EXAM_WF_NOMINAL_UPDATE", "exam_candidate_registrations", result.id, result);
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/save-learner-name`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.body?.batch_id || 0);
      const learnerId = Number(req.body?.learner_id || 0);
      const result = await wfSvc.syncMarksEntryLearnerName(
        query, institutionId, batchId, learnerId, req.body || {}, req.user?.id
      );
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV, message: "Learner name saved successfully." });
    })
  );

  app.patch(
    `${base}/marks-entry-learner/:learnerId`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.body?.batch_id || req.query?.batch_id || 0);
      const learnerId = Number(req.params.learnerId || 0);
      const result = await wfSvc.syncMarksEntryLearnerName(
        query, institutionId, batchId, learnerId, req.body || {}, req.user?.id
      );
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/marks`,
    ...guard,
    marksSaveRateLimit,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.saveMarks(query, institutionId, req.body, req.user?.id, req.user?.role, marksTrailMetaFromReq(req));
      if (rejectServiceError(res, result)) return;
      if (auditLog) {
        await auditLog(req.user, "EXAM_WF_MARKS_SAVE", "exam_marks_records", req.body?.batch_id, {
          learner_id: req.body?.learner_id,
          learning_area: req.body?.learning_area,
          edit_mode: Boolean(req.body?.edit_mode),
          idempotency_key: req.body?.idempotency_key || null
        });
      }
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/marks/bulk`,
    ...guard,
    marksSaveRateLimit,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.saveMarksBulk(query, institutionId, req.body, req.user?.id, req.user?.role, marksTrailMetaFromReq(req));
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/marks-entry/session/process`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const result = await wfSvc.deliverMarksEntrySessionScript(query, institutionId, req.user?.id, {
        ...req.body,
        role: req.user?.role
      });
      if (result.error) return res.status(result.status || 400).json({ error: result.error, rev: REV });
      if (auditLog) {
        await auditLog(req.user, "EXAM_WF_MARKS_ENTRY_SCRIPT", "exam_marks_records", req.body?.batch_id, result);
      }
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/marks/entry-script/print/:sessionRef`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const result = await wfSvc.getMarksEntrySessionScriptPrint(
        query,
        institutionId,
        req.params.sessionRef,
        req.user?.id,
        { ...req.query, role: req.user?.role }
      );
      if (result.error) return res.status(result.status || 400).json({ error: result.error, rev: REV });
      if (req.query.format === "html" && result.print_html) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.send(result.print_html);
      }
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/marks/entry-trail`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (await rejectMarksEntrySuspended(req, res, query, institutionId)) return;
      const items = await wfSvc.listMarksEntryTrail(query, institutionId, req.query);
      res.json({ ...items, rev: REV });
    })
  );

  app.get(
    `${base}/marks/entry`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (await rejectMarksEntrySuspended(req, res, query, institutionId)) return;
      const batchId = Number(req.query.batch_id || 0);
      const items = await wfSvc.listMarksForEntry(query, institutionId, batchId, req.query);
      res.json({ items, rev: REV });
    })
  );

  app.delete(
    `${base}/marks/:id`,
    ...guard,
    asyncHandler(async (_req, res) => {
      res.status(403).json({
        error: "Exam marks cannot be deleted. Edit the mark instead — all entered results are kept permanently.",
        rev: REV
      });
    })
  );

  app.delete(
    `${base}/marks`,
    ...guard,
    asyncHandler(async (_req, res) => {
      res.status(403).json({
        error: "Exam marks cannot be deleted. Edit the mark instead — all entered results are kept permanently.",
        rev: REV
      });
    })
  );

  app.get(
    `${base}/moderation`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = req.query.batch_id ? Number(req.query.batch_id) : null;
      const items = await wfSvc.listModeration(query, institutionId, batchId, {
        skipAutoProcess: req.query.skip_auto_process === "1" || req.query.skip_auto_process === "true",
        skipCache: Boolean(req.query._ || req.query.fresh === "1" || req.query.fresh === "true")
      });
      res.json({ items, rev: REV });
    })
  );

  app.post(
    `${base}/moderation/:batchId/process`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.processModeration(query, institutionId, Number(req.params.batchId), req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/grade1-reconcile/audit`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const batchId = Number(req.query.batch_id || 0);
      const result = await wfSvc.auditGrade1MarksReconciliation(query, institutionId, batchId, {
        grade: req.query.grade || "Grade 1"
      });
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/grade1-reconcile/restore`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const batchId = Number(req.body?.batch_id || req.query.batch_id || 0);
      const result = await wfSvc.restoreGrade1MarksVisibility(
        query,
        institutionId,
        batchId,
        req.user?.id,
        {
          grade: req.body?.grade || "Grade 1",
          reprocess_moderation: req.body?.reprocess_moderation !== false,
          regenerate_merit: req.body?.regenerate_merit === true,
          force_full: req.body?.force_full === true || req.body?.force === true
        }
      );
      if (rejectServiceError(res, result)) return;
      if (auditLog) {
        await auditLog(req.user, "EXAM_WF_GRADE1_RECONCILE", "exam_marks_records", batchId, result);
      }
      res.json({ ...result, rev: REV });
    })
  );

  app.put(
    `${base}/moderation/amend`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.amendModerationMark(query, institutionId, req.body, req.user?.id, req.user?.role);
      if (rejectServiceError(res, result)) return;
      if (auditLog) await auditLog(req.user, "EXAM_WF_MODERATION_AMEND", "exam_marks_records", result.learner_id, result);
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/moderation/amend/bulk`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.bulkAmendModerationMarks(query, institutionId, req.body, req.user?.id, req.user?.role);
      if (rejectServiceError(res, result)) return;
      if (auditLog) await auditLog(req.user, "EXAM_WF_MODERATION_AMEND_BULK", "exam_marks_records", result.batch_id, result);
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/secure-delete/request-otp`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      if (!canSecureDelete(req.user?.role)) {
        return res.status(403).json({ error: "Not allowed.", rev: REV });
      }
      const passwordConfirm = cleanValue(req.body?.password_confirm || "");
      if (!passwordConfirm) return res.status(400).json({ error: "password_confirm is required.", rev: REV });
      const actorRows = await query(
        "SELECT password_hash, email, phone, username FROM users WHERE id = ? AND institution_id = ? LIMIT 1",
        [req.user.id, req.user.institution_id]
      );
      if (!actorRows.length) return res.status(401).json({ error: "Auth context missing.", rev: REV });
      const passwordOk = await verifyPassword(passwordConfirm, actorRows[0].password_hash);
      if (!passwordOk) return res.status(401).json({ error: "Incorrect password.", rev: REV });
      const me = actorRows[0];
      const code = generateOtpCode();
      const identity = `secure-delete:${req.user.id}:${Date.now()}`;
      await query(
        `INSERT INTO otp_sessions
          (session_id, identity_value, role_name, institution_id, payload_json, otp_code, expires_at, otp_channel, destination, verify_attempts, max_attempts, last_attempt_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 5, NULL)`,
        [
          uuidv4(),
          identity,
          "SECURE_DELETE",
          req.user.institution_id,
          JSON.stringify({ user_id: req.user.id, purpose: "secure_delete" }),
          code,
          buildOtpExpiry(),
          otpConsoleChannelAllowed() ? "console" : (me.email ? "email" : "sms"),
          me.email || me.phone || me.username
        ]
      );
      const channel = me.email ? "email" : "sms";
      try {
        await sendOtp({
          channel: otpConsoleChannelAllowed() ? "console" : channel,
          destination: me.email || me.phone || me.username,
          code,
          emailDestination: me.email || null,
          phoneDestination: me.phone || null
        });
      } catch (_) { /* OTP may still be in console for dev */ }
      if (auditLog) await auditLog(req.user, "SECURE_DELETE_OTP_REQUESTED", "otp_sessions", null, { identity });
      res.json({
        message: "OTP sent to your registered contact.",
        identity,
        rev: REV
      });
    })
  );

  app.post(
    `${base}/moderation/revert`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (req.body?.deletion_reason) {
        const secure = await validateSecureDeleteBody(query, req.user, req.body);
        if (secure.error) return res.status(secure.status || 400).json({ error: secure.error, rev: REV });
      }
      const result = await wfSvc.revertModerationMark(query, institutionId, req.body, req.user?.id);
      if (rejectServiceError(res, result)) return;
      if (auditLog) {
        await auditLog(req.user, "EXAM_WF_MODERATION_REVERT", "exam_marks_records", result.learner_id, {
          ...result,
          deletion_reason: req.body?.deletion_reason || null
        });
      }
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/verification/:batchId`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "approve")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.verifyBatch(query, institutionId, Number(req.params.batchId), req.user?.id);
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/merit/:batchId/snapshot`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.params.batchId || 0);
      if (!batchId) return res.status(400).json({ error: "batch_id required.", rev: REV });
      const fresh = req.query.fresh === "1" || req.query.fresh === "true";
      const includeReport = req.query.report === "1" || req.query.report === "true";
      const snapshot = await wfSvc.buildMeritSnapshot(query, institutionId, batchId, req.user?.id, {
        fresh,
        includeReport,
        allowGenerate: req.query.generate === "1"
      });
      if (rejectServiceError(res, snapshot)) return;
      res.json({ ...snapshot, rev: REV });
    })
  );

  app.get(
    `${base}/merit-list/:batchId`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.params.batchId || 0);
      const result = await wfSvc.getMeritList(query, institutionId, batchId);
      res.json({ list_json: result?.list_json || null, generated_at: result?.generated_at || null, rev: REV });
    })
  );

  app.post(
    `${base}/merit-list/:batchId/generate`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.generateMeritList(query, institutionId, Number(req.params.batchId), req.user?.id);
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/merit-list/:batchId/sync-marks`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      if (!canMeritSyncRole(req.user?.role)) {
        return res.status(403).json({
          error: "Only Principal/HOI, Principal/HOI 2, Deputy Principal/HOI, or Director of Studies may load marks to the merit list.",
          rev: REV
        });
      }
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.params.batchId);
      const incremental = Boolean(req.body?.incremental);
      const result = await wfSvc.processModeration(
        query,
        institutionId,
        batchId,
        { incremental },
        req.user?.id
      );
      if (rejectServiceError(res, result)) return;
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/merit-list/:batchId/exclude-learner`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.params.batchId);
      const learnerId = Number(req.body?.learner_id || 0);
      const result = await wfSvc.excludeLearnerFromMeritList(
        query, institutionId, batchId, learnerId, req.user?.id
      );
      if (rejectServiceError(res, result)) return;
      if (auditLog) {
        await auditLog(req.user, "EXAM_WF_MERIT_EXCLUDE_LEARNER", "exam_batch_numbers", batchId, {
          learner_id: learnerId
        });
      }
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/merit-list/:batchId/include-learner`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.params.batchId);
      const learnerId = Number(req.body?.learner_id || 0);
      const result = await wfSvc.includeLearnerInMeritList(
        query, institutionId, batchId, learnerId, req.user?.id
      );
      if (rejectServiceError(res, result)) return;
      if (auditLog) {
        await auditLog(req.user, "EXAM_WF_MERIT_INCLUDE_LEARNER", "exam_batch_numbers", batchId, {
          learner_id: learnerId
        });
      }
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/merit-report/institution-wide`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      let report;
      try {
        report = await generateMeritList(query, institutionId, meritScopeFromQuery(req), meritReportOptions(req));
      } catch (err) {
        console.error("[merit-report/institution-wide]", {
          institutionId,
          batch_number: req.query.batch_number || "",
          error: err?.message || err,
          stack: err?.stack || null
        });
        return res.status(500).json({
          error: "System error while building institution merit report.",
          message: err?.message || "Unknown report build failure.",
          error_code: "SYSTEM_ERROR",
          rev: REV
        });
      }
      if (report.error) {
        return res.status(report.status || 500).json({
          error: report.error,
          message: report.message || report.error,
          pending: report.pending,
          error_code: report.error_code || null,
          rev: REV
        });
      }
      res.json({ report, rev: REV });
    })
  );

  app.get(
    `${base}/merit-report/pdf`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const { sendMeritReportPdf } = require("../src/services/meritReportPdfService");
      let report = await generateMeritList(query, institutionId, meritScopeFromQuery(req), meritReportOptions(req, {
        institution_view: true,
        persist_serial: true
      }));
      if (report.error) return res.status(report.status || 500).json({ error: report.error, pending: report.pending, rev: REV });
      const filename = `merit-report-${String(req.query.batch_number || report.meta?.batch || "export").replace(/[^\w.-]+/g, "_")}`;
      try {
        await sendMeritReportPdf(res, report, filename, {
          engine: req.query.engine
        });
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[merit-report/pdf]", err);
        if (!res.headersSent) {
          return res.status(503).json({
            error: err.message || "PDF generation failed.",
            hint: "Install chromium (apt install chromium-browser) or set CHROME_BIN in .env.",
            rev: REV
          });
        }
      }
    })
  );

  app.get(
    `${base}/merit-report/client-meta`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      res.json({ ip: clientIp(req) || null, rev: REV });
    })
  );

  app.post(
    `${base}/merit-report/qr-dataurl`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      const verifyUrl = String(req.body?.verifyUrl || req.body?.url || "").trim();
      if (!verifyUrl) return res.status(400).json({ error: "verifyUrl required.", rev: REV });
      const qrDataUrl = await buildQrDataUrlForVerifyUrl(verifyUrl);
      if (!qrDataUrl) return res.status(503).json({ error: "QR generation unavailable.", rev: REV });
      res.json({ qrDataUrl, verifyUrl, rev: REV });
    })
  );

  app.post(
    `${base}/merit-report/register-serial`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const report = req.body?.report && typeof req.body.report === "object" ? req.body.report : null;
      if (!report) return res.status(400).json({ error: "Report payload is required.", rev: REV });
      const persisted = await persistMeritDocumentSerial(query, institutionId, report, meritReportOptions(req, {
        persist_serial: true,
        scope: req.body?.scope || meritScopeFromQuery(req),
        batch_id: req.body?.batch_id || report.batch_id || null,
        learner_id: req.body?.learner_id || req.body?.scope?.learnerId || null,
        admissionNo: req.body?.admission_no || req.body?.scope?.admissionNo || null
      }));
      res.json({
        serial: persisted?.meta?.serial || null,
        verifyUrl: persisted?.meta?.verifyUrl || null,
        qrDataUrl: persisted?.qrDataUrl || null,
        meta: {
          ...(persisted?.meta || {}),
          ip: persisted?.meta?.ip || clientIp(req) || null,
          system: persisted?.meta?.system || "Active"
        },
        rev: REV
      });
    })
  );

  app.get(
    `${base}/merit-report/learner/:learnerId`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const learnerId = Number(req.params.learnerId || 0);
      if (!learnerId) return res.status(400).json({ error: "learnerId required.", rev: REV });
      const report = await generateMeritList(query, institutionId, {
        level: "learner",
        grade: req.query.grade || null,
        stream: req.query.stream || null,
        learnerId
      }, meritReportOptions(req, {
        batch_number: req.query.batch_number || "",
        admissionNo: req.query.admission_no || "",
        learnerName: req.query.learner_name || "",
        persist_serial: req.query.export === "1"
      }));
      if (report?.error) {
        return res.status(report.status || 500).json({
          error: report.error,
          message: report.message || report.error,
          rev: REV
        });
      }
      res.json({ report, rev: REV });
    })
  );

  app.post(
    `${base}/merit-report/pdf-from-json`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      let report = req.body?.report && typeof req.body.report === "object" ? req.body.report : null;
      if (!report) return res.status(400).json({ error: "Report payload is required.", rev: REV });
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId && !String(report?.meta?.serial || "").startsWith("IML-")) {
        report = await persistMeritDocumentSerial(query, institutionId, report, meritReportOptions(req, {
          persist_serial: true,
          scope: req.body?.scope || meritScopeFromQuery(req),
          batch_id: req.body?.batch_id || report.batch_id || null
        }));
      }
      const { sendMeritReportPdf } = require("../src/services/meritReportPdfService");
      const filenameRaw = String(req.body?.filename || `merit-report-${report?.meta?.batch || "export"}`);
      const filename = filenameRaw.replace(/\.pdf$/i, "").replace(/[^\w.-]+/g, "_");
      const engine = String(req.body?.engine || "").trim().toLowerCase();
      const html = typeof req.body?.html === "string" && req.body.html.trim() ? req.body.html.trim() : null;
      const noPdfkitFallback = Boolean(req.body?.no_pdfkit_fallback);
      try {
        await sendMeritReportPdf(res, report, filename, {
          engine,
          forcePdfkit: engine === "pdfkit",
          noPdfkitFallback,
          html
        });
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[merit-report/pdf-from-json]", err);
        if (!res.headersSent) {
          return res.status(503).json({
            error: err.message || "PDF generation failed.",
            hint: "Install chromium (apt install chromium-browser) or set CHROME_BIN in .env.",
            rev: REV
          });
        }
      }
    })
  );

  app.get(
    `${base}/exam-script/:learnerId`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const script = await buildLearnerExamScript(query, institutionId, Number(req.params.learnerId), {
        exam_type: req.query.exam_type || "End Term",
        term: req.query.term || "Term 1",
        academic_year: req.query.academic_year || "2026/2027",
        batch_number: req.query.batch_number || ""
      });
      if (script.error) return res.status(script.status || 500).json({ error: script.error, rev: REV });
      res.json({ script, rev: REV });
    })
  );

  app.get(
    `${base}/exam-script/:learnerId/pdf`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const copyType = String(req.query.copy || "learner").toLowerCase();
      const copyLabel = copyType === "institution" ? "INSTITUTION COPY" : "LEARNER'S COPY";
      const script = await buildLearnerExamScript(query, institutionId, Number(req.params.learnerId), {
        exam_type: req.query.exam_type || "End Term",
        term: req.query.term || "Term 1",
        academic_year: req.query.academic_year || "2026/2027",
        batch_number: req.query.batch_number || ""
      });
      if (script.error) return res.status(script.status || 500).json({ error: script.error, rev: REV });
      const { sendAssessmentReportPdf } = require("../src/services/assessmentReportPdfService");
      const safeName = `assessment-${String(script.learner?.name || req.params.learnerId).replace(/[^\w.-]+/g, "_")}-${copyType}`;
      try {
        await sendAssessmentReportPdf(res, script, safeName, copyLabel);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[exam-script/pdf]", err);
        if (!res.headersSent) {
          return res.status(503).json({
            error: err.message || "PDF generation failed.",
            hint: "Install chromium (apt install chromium-browser) or set CHROME_BIN in .env.",
            rev: REV
          });
        }
      }
    })
  );

  app.get(
    `${base}/class-teachers`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const { listClassTeacherAssignments } = require("../src/services/classTeacherRegisterService");
      const items = await listClassTeacherAssignments(query, institutionId, {
        grade: req.query.grade || "",
        stream: req.query.stream || ""
      });
      res.json({ items, rev: REV });
    })
  );

  app.post(
    `${base}/class-teachers`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const { saveClassTeacherAssignment } = require("../src/services/classTeacherRegisterService");
      const result = await saveClassTeacherAssignment(query, institutionId, req.body, req.user?.id);
      if (result.error) return res.status(result.status || 400).json({ error: result.error, rev: REV });
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/malpractice`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const items = await wfSvc.listMalpractice(query, institutionId, req.query);
      res.json({ items, rev: REV });
    })
  );

  app.post(
    `${base}/malpractice`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.createMalpractice(query, institutionId, req.body, req.user?.id);
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.put(
    `${base}/malpractice/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.updateMalpractice(query, institutionId, Number(req.params.id), req.body);
      res.json({ ...result, rev: REV });
    })
  );

  app.delete(
    `${base}/malpractice/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await wfSvc.deleteMalpractice(query, institutionId, Number(req.params.id));
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/ocr/provider-info`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      const { getOcrProviderInfo } = require("../src/services/ocr/cloudOcrProvider");
      res.json({ ...getOcrProviderInfo(), rev: REV });
    })
  );

  app.post(
    `${base}/ocr/upload`,
    ...guard,
    ocrUpload.single("file"),
    validateUploadedFiles({ allowedMime: OCR_UPLOAD_MIME, maxBytes: 15 * 1024 * 1024 }),
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      if (await rejectMarksEntrySuspended(req, res, query, institutionId)) return;
      if (!req.file) return res.status(400).json({ error: "file is required (PDF, JPG, PNG, DOCX, or XLSX).", rev: REV });
      let result;
      try {
        result = await ocrMarksSvc.buildOcrUploadPreview(query, institutionId, req.file, req.body);
      } finally {
        if (req.file?.path) fs.unlink(req.file.path, () => {});
      }
      if (result.error) return res.status(result.status || 400).json({ error: result.error, rev: REV, ...result });
      if (auditLog) {
        await auditLog(req.user, "EXAM_WF_OCR_UPLOAD_PREVIEW", "exam_marks_records", result.batchId, {
          grade: result.grade,
          stream: result.stream,
          learning_area: result.learningArea,
          extracted_count: result.extractedCount
        });
      }
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/ocr/confirm`,
    ...guard,
    marksSaveRateLimit,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      if (await rejectMarksEntrySuspended(req, res, query, institutionId)) return;
      const result = await ocrMarksSvc.confirmOcrMarksUpload(
        query,
        institutionId,
        req.body,
        req.user?.id,
        req.user?.role,
        marksTrailMetaFromReq(req)
      );
      if (rejectServiceError(res, result)) return;
      if (auditLog) {
        await auditLog(req.user, "EXAM_WF_OCR_CONFIRM", "exam_marks_records", req.body?.batchId || req.body?.batch_id, {
          saved: result.saved,
          learners_saved: result.learners_saved,
          source: "ocr_upload"
        });
      }
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/demo/seed`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await requireInstitutionScope(deps, req, res);
      if (!institutionId) return;
      const force = req.query?.force === "1" || req.body?.force;
      const result = await wfSvc.seedDemoData(query, institutionId, req.user?.id, { force });
      if (auditLog) await auditLog(req.user, "EXAM_WF_DEMO_SEED", "exam_workflow_pipeline", institutionId, result);
      res.status(201).json({ ...result, rev: REV });
    })
  );
}

module.exports = { mountExamWorkflowPipelineRoutes, REV };
