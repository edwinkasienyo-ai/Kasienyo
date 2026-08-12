"use strict";

process.env.TZ = process.env.TZ || "Africa/Nairobi";

const express = require("express");
const path = require("path");
const fs = require("fs");
const os = require("os");
const cors = require("cors");
const compression = require("compression");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const nodemailer = require("nodemailer");
const twilio = require("twilio");
const { v4: uuidv4 } = require("uuid");
const crypto = require("crypto");
const { generateExamStemsWithOpenAi } = require("../services/examAiService");
const dayjs = require("dayjs");
const { query } = require("../config/db");
const {
  ROLES,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  GRADES,
  FORMS,
  CBC_LEVELS,
  TERMS,
  YEAR_JOINED_OPTIONS,
  YEAR_JOINED_WIDE_OPTIONS,
  WORLD_COUNTRY_OPTIONS,
  RELIGION_OPTIONS,
  DISABILITY_TYPE_OPTIONS,
  GENDER_OPTIONS,
  ADMISSION_STATUS,
  ORPHAN_STATUS,
  RELATIONSHIP_OPTIONS,
  STAFF_CATEGORY,
  SUBJECTS,
  EXAM_TYPES,
  LEAVE_TYPES,
  TERMS_OF_SERVICE,
  DOCUMENT_CATEGORIES,
  EXPORT_FORMATS
} = require("../config/constants");
const { MODULE_KEYS } = require("../config/moduleKeys");
const {
  COUNTIES,
  INSTITUTION_CATEGORIES,
  KENYA_POSTAL_CODES,
  COUNTY_BY_CODE,
  INSTITUTION_CATEGORY_BY_LABEL
} = require("../config/registrationData");
const { auth } = require("../middleware/auth");
const { registerPlatformTenantGate } = require("../middleware/tenantGate");
const { registerSecurityStateGate } = require("../middleware/securityStateGate");
const { cacheMiddleware, getCacheStats } = require("../middleware/cache");
const { hashPassword, verifyPassword } = require("../utils/password");
const {
  sendSimplePdf,
  sendSimpleExcel,
  sendAdmissionRegisterPdf,
  sendInstitutionBioDataPdf,
  sendAdmissionRegisterExcel,
  formatPrintTimestamp,
  formatInstitutionPoBox,
  ADMISSION_REGISTER_HEADERS
} = require("../services/exportService");
const {
  previewLearnerPersonalNumber,
  assignLearnerSystemId,
  assignLearnerSchoolIdentityIfMissing,
  nextLearnerSerialForInstitution,
  formatLearnerSchoolIdentity
} = require("../services/learnerLsiService");
const { buildInstitutionDashboardExtras } = require("../services/dashboardSummaryExtras");
const { buildInstitutionSummaryStats } = require("../services/dashboardAnalyticsEnrichment");
const { attachDashboardLiveRoutes, notifyDashboardChange } = require("../services/dashboardLiveHub");
const {
  getInstitutionProfile,
  buildLetterheadBootstrapMeta,
  extractTownFromPostalAddress
} = require("../services/institutionProfileService");
const {
  generateOtpCode,
  buildOtpExpiry,
  sendOtp,
  sendTransactionalEmail,
  sendTransactionalSms,
  emailChannelReady,
  smsChannelReady,
  logOtpToDevConsole,
  otpDeliveryConfigured,
  isProductionOtpEnv,
  interpretOtpSendResults,
  buildOtpDeliveryUnavailableMessage
} = require("../services/otpService");
const otpAuthService = require("../services/otpAuthService");
const {
  buildImisWelcomeEmail,
  buildMarksEntryAuthorizationEmail
} = require("../services/emailTemplateService");
const { buildSearchWhere } = require("../utils/sql");
const {
  fetchRecentActivityLogIds,
  fetchActivityLogsByIds
} = require("../utils/activityLogQuery");
const {
  buildCbcSuggestion,
  buildSuggestionFromMappings,
  makeNotes,
  getAllCbcLearningAreas,
  buildBulkCbcEntries,
  getJuniorSecondaryCoreSeedRows,
  getGradesForInstitutionLevelCode,
  getFormsForInstitutionLevelCode,
  getLearningAreasForInstitutionLevelCode,
  normalizeInstitutionLevelCode
} = require("../config/cbcLibrary");
const {
  isInstitutionScopedActor,
  isInstitutionLeadershipRole,
  isExaminationLeadershipRole,
  isExaminationStackModuleKey,
  isInstitutionAccessManagementRole,
  isInstitutionAccessManagementModuleKey,
  isModuleAccessForbiddenForInstitutionUser,
  isInstitutionForbiddenRightsKey,
  isInstitutionForbiddenModuleKey,
  isInstitutionSecurityModuleKey,
  isPeopleRegistryTable,
  getUnlimitedListMax,
  getClientPolicySnapshot
} = require("../config/institutionModulePolicy");
const {
  getAllPortalRoleValues,
  getPortalRoleLabelsMap,
  getInstitutionUserRegistrationRoleValues,
  getInstitutionUserRegistrationRoleOptions,
  getInstitutionAdminRegistrationRoleValues
} = require("../config/portalRoleCatalog");
const {
  KICD_LEVEL_PAGES,
  fetchKicdCatalog,
  extractKicdCurriculumFromCatalog
} = require("../services/kicdCurriculumService");
const { importLocalCurriculumFromPdfDirectory } = require("../services/localCurriculumImportService");
const { saveBulkModuleAccessOverrides } = require("../services/moduleAccessBulkService");
const {
  buildAuthTokenPayload,
  isPrimarySuperSystemDeveloperUser,
  isRegisteredSuperSystemDeveloperUser
} = require("../auth/effectiveAuthContext");
const {
  PLATFORM_INSTITUTION_CODES,
  buildSchoolInstitutionCodePrefix,
  buildSubCountyAbbrev,
  padThree: padInstitutionSerial
} = require("../config/institutionCodeSchema");
const { logger } = require("../utils/logger");

/** Bump when shipping UI/API changes so schools can confirm they run the right copy. */
const IIMS_BUILD_STAMP = process.env.IIMS_BUILD_STAMP || "rev601-aa-full-sync";
const {
  readPublicIndexFingerprint,
  readPublicDashboardFingerprint
} = require("../readIndexFingerprint");
const PUBLIC_INDEX_FINGERPRINT = readPublicIndexFingerprint();
const PUBLIC_DASHBOARD_FINGERPRINT = readPublicDashboardFingerprint();


const frontendOrigin = process.env.FRONTEND_ORIGIN || "http://localhost:5000";
const DEV_FALLBACK_JWT_SECRET = "iims-dev-insecure-secret-change-in-production";
const configuredJwtSecret = String(process.env.JWT_SECRET || "").trim();
const JWT_SECRET =
  configuredJwtSecret ||
  (String(process.env.NODE_ENV || "").toLowerCase() !== "production"
    ? DEV_FALLBACK_JWT_SECRET
    : "");


function skipRateLimit(_req, _res, next) {
  return next();
}

const uploadsPath = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true });
}


const upload = multer({
  storage: multer.diskStorage({
    destination: (_, __, cb) => cb(null, uploadsPath),
    filename: (_, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
  })
});

const HERO_IMAGE_MAX_BYTES = Number(process.env.HERO_IMAGE_MAX_BYTES || 6 * 1024 * 1024);
const HERO_IMAGE_ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif"
]);
const HERO_IMAGE_EXTENSION_BY_MIME = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif"
};

const heroImageUpload = multer({
  storage: multer.diskStorage({
    destination: (_, __, cb) => cb(null, uploadsPath),
    filename: (req, file, cb) => {
      const mappedExtension = HERO_IMAGE_EXTENSION_BY_MIME[file.mimetype];
      const sourceExtension = cleanValue(path.extname(file.originalname)).toLowerCase();
      const extension = mappedExtension || sourceExtension || ".jpg";
      const institutionId = Number(req?.user?.institution_id || 0);
      const filePrefix = institutionId > 0 ? `index-hero-inst-${institutionId}` : "index-hero-default";
      cb(null, `${filePrefix}-${Date.now()}${extension}`);
    }
  }),
  limits: {
    fileSize: HERO_IMAGE_MAX_BYTES
  },
  fileFilter: (_, file, cb) => {
    if (!HERO_IMAGE_ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error("Unsupported image format. Use JPEG, PNG, WEBP, GIF, or AVIF."));
    }
    return cb(null, true);
  }
});

function heroImageUploadMiddleware(req, res, next) {
  heroImageUpload.single("hero_image")(req, res, (error) => {
    if (!error) {
      return next();
    }
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        error: `Hero image exceeds size limit of ${Math.round(HERO_IMAGE_MAX_BYTES / (1024 * 1024))}MB.`
      });
    }
    return res.status(400).json({ error: error.message || "Hero image upload failed." });
  });
}

function normalizeUploadPath(uploadPath) {
  const cleaned = cleanValue(uploadPath);
  if (!cleaned.startsWith("/uploads/")) return null;
  const fileName = cleaned.replace("/uploads/", "");
  if (!fileName || fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) return null;
  return { fileName, uploadPath: `/uploads/${fileName}` };
}

function resolveHeroAssetByUploadPath(uploadPath) {
  const normalized = normalizeUploadPath(uploadPath);
  if (!normalized) return null;
  const absolutePath = path.join(uploadsPath, normalized.fileName);
  if (!fs.existsSync(absolutePath)) return null;
  const stats = fs.statSync(absolutePath);
  return {
    file_name: normalized.fileName,
    hero_image_path: normalized.uploadPath,
    hero_image_url: `${normalized.uploadPath}?v=${Number(stats.mtimeMs || Date.now())}`,
    updated_at: stats.mtime.toISOString()
  };
}

function resolveGenericHeroAsset() {
  const legacyCandidates = [
    "index-hero.jpg",
    "index-hero.jpeg",
    "index-hero.png",
    "index-hero.webp",
    "index-hero.gif",
    "index-hero.avif"
  ];
  for (const candidate of legacyCandidates) {
    const legacy = resolveHeroAssetByUploadPath(`/uploads/${candidate}`);
    if (legacy) return legacy;
  }
  return {
    file_name: "imis-hero.jpg",
    hero_image_path: "/assets/imis-hero.jpg",
    hero_image_url: "/assets/imis-hero.jpg",
    updated_at: null
  };
}

async function resolveHeroImageAsset({ institutionId = null } = {}) {
  if (Number(institutionId || 0) > 0) {
    const rows = await query(
      `SELECT login_hero_image_path
       FROM institutions
       WHERE id = ?
       LIMIT 1`,
      [Number(institutionId)]
    );
    const scopedAsset = resolveHeroAssetByUploadPath(rows[0]?.login_hero_image_path);
    if (scopedAsset) {
      return {
        ...scopedAsset,
        institution_id: Number(institutionId)
      };
    }
  }
  return {
    ...resolveGenericHeroAsset(),
    institution_id: Number(institutionId || 0) || null
  };
}

async function cleanupOldInstitutionHeroImage({ institutionId, currentUploadPath }) {
  const rows = await query(
    `SELECT login_hero_image_path
     FROM institutions
     WHERE id = ?
     LIMIT 1`,
    [Number(institutionId || 0)]
  );
  const oldPath = rows[0]?.login_hero_image_path;
  const normalizedOld = normalizeUploadPath(oldPath);
  const normalizedCurrent = normalizeUploadPath(currentUploadPath);
  if (!normalizedOld || !normalizedCurrent) return;
  if (normalizedOld.uploadPath === normalizedCurrent.uploadPath) return;
  const expectedPrefix = `index-hero-inst-${Number(institutionId)}-`;
  if (!normalizedOld.fileName.startsWith(expectedPrefix)) return;
  const absolutePath = path.join(uploadsPath, normalizedOld.fileName);
  if (!fs.existsSync(absolutePath)) return;
  try {
    fs.unlinkSync(absolutePath);
  } catch (_) {
    // Ignore stale image cleanup failures.
  }
}

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function issueToken(payload) {
  if (!JWT_SECRET) {
    throw new Error(
      "JWT configuration error: JWT_SECRET is missing. Set JWT_SECRET in your environment."
    );
  }
  const startedAt = cleanValue(payload?.login_session_started_at) || dayjs().format("YYYY-MM-DD HH:mm:ss");
  return jwt.sign(
    {
      ...payload,
      login_session_started_at: startedAt
    },
    JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || `${SESSION_MAX_HOURS}h`
    }
  );
}

function resolveSessionStartedAt(payload = {}) {
  const explicit = cleanValue(payload.login_session_started_at);
  if (explicit) {
    const parsed = dayjs(explicit);
    if (parsed.isValid()) return parsed;
  }
  if (payload.iat) {
    const fromIat = dayjs.unix(Number(payload.iat));
    if (fromIat.isValid()) return fromIat;
  }
  return null;
}

function isSessionExpired(payload = {}) {
  const startedAt = resolveSessionStartedAt(payload);
  if (!startedAt) return false;
  return dayjs().diff(startedAt) >= SESSION_MAX_MS;
}

async function auditLog(user, action, entity, entityId, details = null, options = {}) {
  const institutionId =
    Number(options.institutionId || 0) ||
    Number(details?.institution_id || 0) ||
    Number(details?.target_institution_id || 0) ||
    Number(user?.institution_id || 0) ||
    null;
  await query(
    `INSERT INTO activity_logs
      (institution_id, actor_user_id, actor_role, action, entity_name, entity_id, details_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      user?.id || null,
      user?.role || null,
      action,
      entity,
      entityId || null,
      details ? JSON.stringify(details) : null
    ]
  );
}

function hasPermission(role, permission) {
  return (ROLE_PERMISSIONS[normalizeRole(role)] || []).includes(permission);
}

function isPrincipalHoiRole(role = "") {
  return isAnyPrincipalHoiRole(role);
}

function isDeputyHoiRole(role = "") {
  return normalizeRole(role) === ROLES.DEPUTY_HEAD_OF_INSTITUTION;
}

function isTeachingStaffRole(role = "") {
  const normalized = normalizeRole(role);
  return [
    ROLES.TEACHER,
    ROLES.CLASS_TEACHER,
    ROLES.SENIOR_TEACHER,
    ROLES.HEAD_OF_DEPARTMENT,
    ROLES.DIRECTOR_OF_STUDIES
  ].includes(normalized);
}

async function userHasActiveEntryAuth(userId, institutionId) {
  if (!userId || !institutionId) return false;
  try {
    const byUser = await query(
      `SELECT id FROM exam_entry_authorizations
       WHERE institution_id = ? AND user_id = ?
       LIMIT 1`,
      [institutionId, userId]
    );
    if (byUser.length) return true;
    const userRows = await query(
      `SELECT full_name FROM users WHERE id = ? LIMIT 1`,
      [userId]
    );
    const userName = cleanValue(userRows[0]?.full_name).toLowerCase();
    if (!userName) return false;
    const byExactName = await query(
      `SELECT id FROM exam_entry_authorizations
       WHERE institution_id = ?
         AND (user_id IS NULL OR user_id = 0)
         AND LOWER(TRIM(staff_name)) = ?
       LIMIT 1`,
      [institutionId, userName]
    );
    return byExactName.length > 0;
  } catch (_) {
    return false;
  }
}

function canActorDeleteAnyRecords(user = {}) {
  const role = normalizeRole(user?.role);
  if (isDeputyHoiRole(role)) return false;
  if (isSuperSystemDeveloperRole(role) || isPrincipalHoiRole(role)) return true;
  return hasPermission(role, PERMISSIONS.DELETE);
}

function canActorDeletePeopleRecords(user = {}) {
  const role = normalizeRole(user?.role);
  const raw = cleanValue(user?.role).toUpperCase();
  if (isSuperSystemDeveloperRole(role) || isPrincipalHoiRole(role)) return true;
  if (role === ROLES.HEAD_OF_INSTITUTION_2) return true;
  if (/HEAD_OF_INSTITUTION_2|PRINCIPAL\s*HOI\s*2|HOI\s*2/i.test(raw)) return true;
  return false;
}

function isProtectedInstitutionLeaderRole(role = "") {
  const normalized = normalizeRole(role);
  return [
    ROLES.ADMIN,
    ROLES.HEAD_OF_INSTITUTION,
    ROLES.HEAD_OF_INSTITUTION_2,
    ROLES.ICT_MANAGER
  ].includes(normalized);
}

const { archiveExamMarks } = require("../services/examRecordProtection");

async function deleteUserDependentRows(userId) {
  const id = Number(userId);
  if (!id) return;
  await query("DELETE FROM user_module_access_overrides WHERE user_id = ?", [id]).catch(() => {});
  await query("DELETE FROM module_access_grants WHERE user_id = ?", [id]).catch(() => {});
  await query("DELETE FROM system_developer_institution_assignments WHERE developer_user_id = ?", [id]).catch(
    () => {}
  );
}

async function deleteLearnerDependentRows(learnerId, institutionId = 0) {
  const lid = Number(learnerId || 0);
  const iid = Number(institutionId || 0);
  if (!lid) return { deleted: 0 };

  const optionalDeletes = [
    "DELETE FROM exam_malpractice_records WHERE learner_id = ?",
    "DELETE FROM competency_evidence_uploads WHERE learner_id = ?",
    "DELETE FROM finance_fee_payments WHERE learner_id = ?",
    "DELETE FROM graduation_decisions WHERE learner_id = ?",
    "DELETE FROM promotion_decisions WHERE learner_id = ?",
    "DELETE FROM exam_nominal_roll WHERE learner_id = ?",
    "DELETE FROM exam_candidate_registrations WHERE learner_id = ?",
    "DELETE FROM exam_registrations WHERE learner_id = ?",
    "DELETE FROM assignment_submissions WHERE learner_id = ?",
    "DELETE FROM attendance_records WHERE learner_id = ?",
    "DELETE FROM misconduct_incidents WHERE learner_id = ?",
    "DELETE FROM learner_assignments WHERE learner_id = ?",
    "DELETE FROM lex_records WHERE learner_id = ?"
  ];

  // FK-bound rows must be removed before DELETE FROM learners (no information_schema checks).
  const marksResult = await query("DELETE FROM academic_marks WHERE learner_id = ?", [lid]);
  let deleted = Number(marksResult?.affectedRows || 0);
  const archivedExam = await archiveExamMarks(query, {
    learnerId: lid,
    institutionId: iid || null,
    reason: "Learner registry removal — exam marks archived (not deleted)"
  });
  deleted += Number(archivedExam?.affectedRows || 0);

  for (const sql of optionalDeletes) {
    // eslint-disable-next-line no-await-in-loop
    const result = await query(sql, [lid]).catch(() => null);
    deleted += Number(result?.affectedRows || 0);
  }

  if (iid) {
    const scopedDeletes = [
      "DELETE FROM academic_marks WHERE institution_id = ? AND learner_id = ?",
      "DELETE FROM exam_candidate_registrations WHERE institution_id = ? AND learner_id = ?"
    ];
    for (const sql of scopedDeletes) {
      // eslint-disable-next-line no-await-in-loop
      const result = await query(sql, [iid, lid]).catch(() => null);
      deleted += Number(result?.affectedRows || 0);
    }
    const archivedScoped = await archiveExamMarks(query, {
      institutionId: iid,
      learnerId: lid,
      reason: "Learner registry removal — exam marks archived (not deleted)"
    });
    deleted += Number(archivedScoped?.affectedRows || 0);
  }

  return { deleted, learner_id: lid };
}

function enforcePermission(permission) {
  return (req, res, next) => {
    const normalizedRole = normalizeRole(req.user?.role);
    if (isSuperSystemDeveloperRole(normalizedRole) || isSuperSystemDeveloperUsername(req.user?.username)) {
      return next();
    }
    if (normalizedRole === ROLES.SYSTEM_DEVELOPER && String(permission || "").toUpperCase() === PERMISSIONS.DELETE) {
      return res.status(403).json({ error: "System Developer accounts cannot delete records." });
    }
    if (isPrincipalHoiRole(normalizedRole)) {
      return next();
    }
    if (isDeputyHoiRole(normalizedRole) && String(permission || "").toUpperCase() === PERMISSIONS.DELETE) {
      return res.status(403).json({ error: "Deputy Principal/HOI cannot delete records. Edit access is allowed." });
    }
    if (!hasPermission(req.user.role, permission)) {
      return res.status(403).json({ error: `Missing permission: ${permission}` });
    }
    return next();
  };
}

function enforceRole(roles = []) {
  return (req, res, next) => {
    const normalizedRole = normalizeRole(req.user.role);
    if (normalizedRole === ROLES.SUPER_SYSTEM_DEVELOPER) {
      return next();
    }
    if (normalizedRole === ROLES.SYSTEM_DEVELOPER && roles.includes(ROLES.SYSTEM_DEVELOPER)) {
      return next();
    }
    if (
      normalizedRole === ROLES.SYSTEM_ADMINISTRATOR &&
      (roles.includes(ROLES.ADMIN) ||
        roles.includes(ROLES.HEAD_OF_INSTITUTION) ||
        roles.includes(ROLES.HEAD_OF_INSTITUTION_2))
    ) {
      return next();
    }
    if (roleMatchesEnforcement(normalizedRole, roles)) {
      return next();
    }
    if (
      isPrincipalHoiRole(normalizedRole) &&
      roles.some((role) => isPrincipalHoiRole(role) || normalizeRole(role) === ROLES.ADMIN)
    ) {
      return next();
    }
    if (!roles.includes(normalizedRole)) {
      return res.status(403).json({ error: "Role is not allowed for this action." });
    }
    return next();
  };
}

function toPortal(role) {
  switch (normalizeRole(role)) {
    case ROLES.SUPER_SYSTEM_DEVELOPER:
      return "Super System Developer Console";
    case ROLES.SYSTEM_DEVELOPER:
      return "System Developer Console";
    case ROLES.SYSTEM_ADMINISTRATOR:
      return "System Administrator Dashboard";
    case ROLES.ADMIN:
      return "Administrator Dashboard";
    case ROLES.HEAD_OF_INSTITUTION:
      return "Head of Institution Portal";
    case ROLES.HEAD_OF_INSTITUTION_2:
      return "Principal / HOI 2 Portal";
    case ROLES.MOD:
      return "MoE Oversight Portal";
    case ROLES.TSC:
      return "TSC Oversight Portal";
    case ROLES.TEACHER:
      return "Teacher Portal";
    case ROLES.NON_TEACHING_STAFF:
      return "Non-Teaching Staff Portal";
    case ROLES.PARENT:
      return "Parent Portal";
    case ROLES.BOM:
      return "Board of Management Portal";
    case ROLES.LEARNER:
      return "Learners Portal";
    case ROLES.SUPPLIER:
      return "Supplier Portal";
    case ROLES.CONTRACTOR:
      return "Contractor Portal";
    default:
      return "General Portal";
  }
}

function cleanValue(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function normalizeRole(value) {
  const base = cleanValue(value)
    .toUpperCase()
    .replace(/[\s/\-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  if (!base) return "";
  const roleAliases = {
    SUPER_SYSTEM_DEVELOPER: ROLES.SUPER_SYSTEM_DEVELOPER,
    SUPER_SYSTEMDEVELOPER: ROLES.SUPER_SYSTEM_DEVELOPER,
    SYSTEM_DEVELOPER: ROLES.SYSTEM_DEVELOPER,
    SYTEM_DEVELOPER: ROLES.SYSTEM_DEVELOPER,
    SYSTEM_ADMINISTRATOR: ROLES.SYSTEM_ADMINISTRATOR,
    SYSTEM_ADMIN: ROLES.SYSTEM_ADMINISTRATOR,
    ADMINISTRATOR: ROLES.ADMIN,
    SCHOOL_ADMIN: ROLES.ADMIN,
    HOI_ADMINISTRATOR: ROLES.HEAD_OF_INSTITUTION,
    HOI_ADMIN: ROLES.HEAD_OF_INSTITUTION,
    HOI: ROLES.HEAD_OF_INSTITUTION,
    D_HOI: ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    DEPUTY_HOI: ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    DEPUTY_HEAD_OF_INSTITUTION: ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    DEPUTY_PRINCIPAL: ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    HEAD: ROLES.HEAD_OF_INSTITUTION,
    HEAD_TEACHER: ROLES.HEAD_OF_INSTITUTION,
    SENIOR_TEACHER: ROLES.SENIOR_TEACHER,
    SENIORTEACHER: ROLES.SENIOR_TEACHER,
    HOD: ROLES.HEAD_OF_DEPARTMENT,
    HEAD_OF_DEPARTMENT: ROLES.HEAD_OF_DEPARTMENT,
    HEAD_DEPARTMENT: ROLES.HEAD_OF_DEPARTMENT,
    HOI2: ROLES.HEAD_OF_INSTITUTION_2,
    HOI_2: ROLES.HEAD_OF_INSTITUTION_2,
    PRINCIPAL_HOI2: ROLES.HEAD_OF_INSTITUTION_2,
    PRINCIPAL_HOI_2: ROLES.HEAD_OF_INSTITUTION_2,
    HEAD_OF_INSTITUTION_2: ROLES.HEAD_OF_INSTITUTION_2,
    PRINCIPAL: ROLES.HEAD_OF_INSTITUTION,
    HEAD_OF_SCHOOL: ROLES.HEAD_OF_INSTITUTION,
    SR_TEACHER: ROLES.SENIOR_TEACHER,
    TSC_SCD: ROLES.TSC,
    TSC_SUB_COUNTY_DIRECTOR: ROLES.TSC,
    MOE_SCD: ROLES.MOD,
    MOD_SCD: ROLES.MOD,
    TSC_CD: ROLES.TSC,
    TSC_COUNTY_DIRECTOR: ROLES.TSC,
    MOE_CD: ROLES.MOD,
    MOD_CD: ROLES.MOD,
    MOE_RD: ROLES.MOD,
    MOD_RD: ROLES.MOD,
    TSC_RD: ROLES.TSC,
    TSC_REGIONAL_DIRECTOR: ROLES.TSC,
    MINISTRY_REGIONAL_DIRECTOR: ROLES.MOD,
    SUPPORT_STAFF: ROLES.NON_TEACHING_STAFF,
    NON_TEACHING: ROLES.NON_TEACHING_STAFF,
    NONTEACHING: ROLES.NON_TEACHING_STAFF,
    BOM_MEMBER: ROLES.BOM,
    BOARD_OF_MANAGEMENT: ROLES.BOM,
    PARENT_GUARDIAN: ROLES.PARENT,
    MOE: ROLES.MOD,
    MINISTRY_OF_EDUCATION_MOE: ROLES.MOD,
    MINISTRY_OF_EDUCATION: ROLES.MOD,
    MINISTRY_OF_BASIC_EDUCATION: ROLES.MOD,
    SUPPLIERS_CONTRACTORS_SERVICE_PROVIDERS: ROLES.SUPPLIER,
    SUPPLIERS_CONTUCTORS_SERVICE_PROVIDERS: ROLES.SUPPLIER,
    SUPPLIER_CONTRACTOR_SERVICE_PROVIDER: ROLES.SUPPLIER,
    SERVICE_PROVIDER: ROLES.SUPPLIER,
    SYSTEMDEVELOPER: ROLES.SYSTEM_DEVELOPER,
    CONTRACTORS: ROLES.CONTRACTOR,
    LEARNER_PORTAL: ROLES.LEARNER
  };
  if (roleAliases[base]) {
    return roleAliases[base];
  }
  return Object.values(ROLES).includes(base) ? base : base;
}

function cleanOptionalValue(value) {
  const cleaned = cleanValue(value);
  return cleaned || null;
}

function optionalUpper(value) {
  const cleaned = cleanOptionalValue(value);
  return cleaned ? cleaned.toUpperCase() : null;
}

function normalizePhoneInput(value) {
  const cleaned = cleanValue(value);
  if (!cleaned) return null;
  const compact = cleaned.replace(/\s+/g, "");
  if (compact.length > 25) {
    return null;
  }
  if (!/^[0-9+]+$/.test(compact)) {
    return null;
  }
  const acceptedPrefixes = ["07", "01", "+254", "+"];
  if (!acceptedPrefixes.some((prefix) => compact.startsWith(prefix))) {
    return null;
  }
  return compact;
}

function hasAllowedPhonePrefix(value) {
  const normalized = normalizePhoneInput(value);
  if (!normalized) return true;
  return (
    normalized.startsWith("07") ||
    normalized.startsWith("01") ||
    normalized.startsWith("+254") ||
    normalized.startsWith("+")
  );
}

const PUBLIC_ROLE_OPTIONS = Array.from(
  new Set([...getAllPortalRoleValues(), ROLES.SYSTEM_DEVELOPER])
);
const HIGH_PRIVILEGE_REGISTRATION_ROLES = new Set([
  ROLES.SUPER_SYSTEM_DEVELOPER,
  ROLES.SYSTEM_DEVELOPER,
  ROLES.MOD,
  ROLES.TSC,
  ROLES.HEAD_OF_INSTITUTION,
  ROLES.HEAD_OF_INSTITUTION_2,
  ROLES.DEPUTY_HEAD_OF_INSTITUTION,
  ROLES.ICT_MANAGER,
  ROLES.ADMIN
]);

const AGREEMENT_COMPANY = {
  name: "Barrister Digital Solutions Limited",
  email: "mwendeguenterpriseltd@gmail.com",
  phone: "+254 725 757 767"
};
const RECYCLE_BIN_RETENTION_YEARS = Number(process.env.RECYCLE_BIN_RETENTION_YEARS || 15);
const {
  INSTITUTION_RECYCLE_RETENTION_YEARS,
  ENTERPRISE_RECYCLE_RETENTION_YEARS,
  ALLOW_RECYCLE_PHYSICAL_PURGE
} = require("../config/dataRetentionPolicy");
const {
  applyRecycleRetentionPolicy,
  backfillRecycleBinFromDeleteLogs,
  backfillAllInstitutionsRecycleBin,
  normalizeRecycleListRow,
  filterRecycleRowsForActor
} = require("../services/recycleBinService");
const {
  provisionInstitutionPortalDefaults,
  ensureInstitutionRecycleBinAccess
} = require("../services/institutionProvisioningService");
const {
  isAnyPrincipalHoiRole,
  getPeerHoiUserIds,
  excludePeerHoiUsers,
  excludePeerHoiActivityLogs,
  buildPeerHoiHiddenRolesForDeleter,
  excludePeerHoiRecycleItems,
  isSuperSystemDeveloperActor,
  roleMatchesEnforcement
} = require("../services/hoiPeerIsolationService");
const {
  syncFromUserRegistry,
  syncFromBioProfile,
  syncAllProfilesFromUserRegistry,
  enrichTeacherRowsFromRegistry,
  ensureBioProfileForUser,
  isTpVlTeacherProfile
} = require("../services/institutionStaffIdentitySyncService");
const {
  syncFromLearnerRegistry,
  handleLearnerDeletedFromDownstream
} = require("../services/institutionLearnerIdentitySyncService");

const PASSWORD_ROTATION_DAYS = Number(process.env.PASSWORD_ROTATION_DAYS || 90);
const PASSWORD_ROTATION_EXEMPT_ROLES = new Set([ROLES.SUPER_SYSTEM_DEVELOPER]);

const SUPER_SYSTEM_DEVELOPER_ONLY_MODULE_KEYS = new Set([
  MODULE_KEYS.SYSTEM_CONFIG,
  MODULE_KEYS.AI_SETTINGS
]);

const institutionModuleKeyCache = new Map();
const INSTITUTION_MODULE_CACHE_TTL_MS = 30_000;

function moduleAccessAliasKeys(moduleKey = "") {
  if (
    moduleKey === MODULE_KEYS.CURRICULUM_MANAGEMENT ||
    moduleKey === MODULE_KEYS.CONTENT_MANAGEMENT ||
    moduleKey === MODULE_KEYS.LAWS
  ) {
    return [
      MODULE_KEYS.LAWS,
      MODULE_KEYS.CURRICULUM_MANAGEMENT,
      MODULE_KEYS.CONTENT_MANAGEMENT,
      "content-management"
    ];
  }
  if (moduleKey === MODULE_KEYS.ACCESS_CONTROL || moduleKey === MODULE_KEYS.SECURITY_AUDIT) {
    return [MODULE_KEYS.ACCESS_CONTROL, MODULE_KEYS.SECURITY_AUDIT, "security-login-audit"];
  }
  if (moduleKey === MODULE_KEYS.COMMS_CENTER || moduleKey === MODULE_KEYS.COMMUNICATION_MESSAGES) {
    return [MODULE_KEYS.COMMS_CENTER, MODULE_KEYS.COMMUNICATION_MESSAGES];
  }
  if (
    moduleKey === MODULE_KEYS.INSTITUTION_PROFILE_SETTINGS ||
    moduleKey === MODULE_KEYS.INSTITUTION_LETTERHEAD_UPLOAD
  ) {
    return [MODULE_KEYS.INSTITUTION_PROFILE_SETTINGS, MODULE_KEYS.INSTITUTION_LETTERHEAD_UPLOAD];
  }
  return [moduleKey];
}

function filterInstitutionModuleKey(moduleKey = "") {
  const key = String(moduleKey || "").trim();
  if (!key) return "";
  if (isInstitutionForbiddenModuleKey(key)) return "";
  if (isInstitutionForbiddenRightsKey(key, "")) return "";
  if (isInstitutionSecurityModuleKey(key)) return "";
  if (SUPER_SYSTEM_DEVELOPER_ONLY_MODULE_KEYS.has(key)) return "";
  return key;
}

async function listInstitutionApprovedModuleKeys(institutionId) {
  const instId = Number(institutionId || 0);
  if (!instId) return new Set();
  const cacheKey = String(instId);
  const cached = institutionModuleKeyCache.get(cacheKey);
  if (cached && Date.now() - cached.at < INSTITUTION_MODULE_CACHE_TTL_MS) {
    return cached.keys;
  }
  const keys = new Set();
  try {
    const grantRows = await query(
      `SELECT DISTINCT module_key
       FROM module_access_grants
       WHERE institution_id = ? AND approved = 1
         AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')`,
      [instId]
    );
    grantRows.forEach((row) => {
      const key = filterInstitutionModuleKey(row.module_key);
      if (key) keys.add(key);
    });
    const overrideRows = await query(
      `SELECT DISTINCT module_key
       FROM user_module_access_overrides
       WHERE institution_id = ? AND can_access = 1
         AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')`,
      [instId]
    );
    overrideRows.forEach((row) => {
      const key = filterInstitutionModuleKey(row.module_key);
      if (key) keys.add(key);
    });
  } catch (_) {
    /* grants tables may be absent on first boot */
  }
  institutionModuleKeyCache.set(cacheKey, { at: Date.now(), keys });
  return keys;
}

function invalidateInstitutionModuleKeyCache(institutionId) {
  if (institutionId) institutionModuleKeyCache.delete(String(Number(institutionId)));
  else institutionModuleKeyCache.clear();
}

async function institutionHasApprovedModule(institutionId, moduleKey) {
  const keys = await listInstitutionApprovedModuleKeys(institutionId);
  const aliases = [...new Set(moduleAccessAliasKeys(moduleKey).filter(Boolean))];
  return aliases.some((key) => keys.has(key));
}

function newUserMustChangePassword(role, autoGenerated = true) {
  if (PASSWORD_ROTATION_EXEMPT_ROLES.has(normalizeRole(role))) return 0;
  return autoGenerated ? 1 : 0;
}
const PASSWORD_MIN_LENGTH = Number(process.env.PASSWORD_MIN_LENGTH || 6);
const USERNAME_MIN_LENGTH = Number(process.env.USERNAME_MIN_LENGTH || 5);
const LOGIN_MAX_ATTEMPTS = Number(process.env.LOGIN_MAX_ATTEMPTS || 5);
const LOGIN_LOCKOUT_MINUTES = Number(process.env.LOGIN_LOCKOUT_MINUTES || 15);
const OTP_MAX_VERIFY_ATTEMPTS = Number(process.env.OTP_MAX_VERIFY_ATTEMPTS || 999999);
const SESSION_MAX_HOURS = Math.max(Number(process.env.SESSION_MAX_HOURS || 12), 1);
const SESSION_MAX_MS = SESSION_MAX_HOURS * 60 * 60 * 1000;
const OTP_RESEND_COOLDOWN_SECONDS = Number(process.env.OTP_RESEND_COOLDOWN_SECONDS || 30);
const ACCOUNT_MUTATION_COOLDOWN_SECONDS = Number(process.env.ACCOUNT_MUTATION_COOLDOWN_SECONDS || 5);
const LOGIN_JITTER_MAX_MS = Number(process.env.LOGIN_JITTER_MAX_MS || 0);
const SYSTEM_DEVELOPER_MAX_ACCOUNTS = Number(process.env.SYSTEM_DEVELOPER_MAX_ACCOUNTS || 5000);
const SUPER_SYSTEM_DEVELOPER_MAX_ACCOUNTS = Number(process.env.SUPER_SYSTEM_DEVELOPER_MAX_ACCOUNTS || 3);
const SUPER_SYSTEM_DEVELOPER_USERNAMES = Array.from(
  new Set(
    cleanValue(process.env.SUPER_SYSTEM_DEVELOPER_USERNAMES || "ANYAMA254")
      .split(",")
      .map((item) => cleanValue(item))
      .filter(Boolean)
  )
).slice(0, SUPER_SYSTEM_DEVELOPER_MAX_ACCOUNTS);
const REQUEST_RATE_WINDOW_MS = Number(process.env.REQUEST_RATE_WINDOW_MS || 15 * 60 * 1000);
const MAX_PUBLIC_BODY_KEYS = Number(process.env.MAX_PUBLIC_BODY_KEYS || 120);
const REQUEST_RATE_TRACKER = new Map();
const OTP_REQUEST_TRACKER = new Map();
const ACCOUNT_MUTATION_TRACKER = new Map();

function padThree(value) {
  return String(Number(value) || 0).padStart(3, "0");
}

function parseTruthy(value) {
  if (typeof value === "boolean") return value;
  const normalized = cleanValue(value).toLowerCase();
  if (!normalized) return false;
  return ["1", "true", "yes", "y", "on"].includes(normalized);
}

function buildWelcomeCredentialSmsText({
  fullName,
  institutionCode,
  username,
  temporaryPassword
}) {
  return [
    "IMIS SYSTEM: Welcome",
    fullName || "User",
    `Inst: ${institutionCode || "—"}.`,
    `User: ${username || "—"}.`,
    `Temp password: ${temporaryPassword || "—"}.`,
    "Change password on first login."
  ].join(" ");
}

function shouldExposeOtpToLoginClient({ nodeEnv }) {
  const isProd =
    isProductionOtpEnv() || String(nodeEnv || process.env.NODE_ENV || "").toLowerCase() === "production";
  if (isProd) return false;
  if (parseTruthy(process.env.IMIS_RETURN_OTP_IN_LOGIN_RESPONSE)) return true;
  return true;
}

function clientLoginOtpPayload(otpSession, { nodeEnv }) {
  if (!otpSession?.code) return {};
  if (!shouldExposeOtpToLoginClient({ nodeEnv })) return {};
  return { dev_otp: otpSession.code };
}

function parseBoundedInt(value, { fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  if (parsed < min) return min;
  if (parsed > max) return max;
  return parsed;
}

function isSuperSystemDeveloperUsername(value) {
  return SUPER_SYSTEM_DEVELOPER_USERNAMES.includes(cleanValue(value));
}

function isSuperSystemDeveloperRole(role) {
  return normalizeRole(role) === ROLES.SUPER_SYSTEM_DEVELOPER;
}

function isAnySystemDeveloperRole(role) {
  const normalized = normalizeRole(role);
  return normalized === ROLES.SUPER_SYSTEM_DEVELOPER || normalized === ROLES.SYSTEM_DEVELOPER;
}

async function delayWithRandomJitter() {
  const maxDelay = Math.max(LOGIN_JITTER_MAX_MS, 0);
  if (!maxDelay) return;
  const delay = Math.floor(Math.random() * (maxDelay + 1));
  await new Promise((resolve) => setTimeout(resolve, delay));
}

function getClientIp(req) {
  const forwarded = cleanValue(req.headers["x-forwarded-for"]);
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return cleanValue(req.ip || req.socket?.remoteAddress || "unknown");
}

function getClientMachineName(req) {
  return (
    cleanValue(req.headers["x-machine-name"]) ||
    cleanValue(req.headers["x-client-machine"]) ||
    cleanValue(req.headers["x-forwarded-host"]) ||
    cleanValue(req.hostname) ||
    cleanValue(req.headers.host) ||
    "unknown-machine"
  );
}

async function augmentAuthAuditDetailsWithInstitution(authDetails, institutionId = null, institutionCodeFallback = null) {
  let code = institutionCodeFallback;
  let name = null;
  const nid = Number(institutionId || 0);
  if (!code && nid) {
    try {
      const rows = await query(
        `SELECT institution_code, institution_name FROM institutions WHERE id = ? LIMIT 1`,
        [nid]
      );
      if (rows.length) {
        code = cleanValue(rows[0]?.institution_code) || code;
        name = cleanValue(rows[0]?.institution_name) || null;
      }
    } catch (_) {
      code = institutionCodeFallback;
    }
  }
  return {
    ...authDetails,
    institution_id: nid || authDetails.institution_id || null,
    institution_code: cleanValue(authDetails.institution_code) || cleanValue(code) || null,
    institution_name: cleanValue(authDetails.institution_name) || name || null
  };
}

function buildAuthAuditDetails(req, username, extra = {}) {
  const institutionCode = extra.institution_code
    ? optionalUpper(extra.institution_code)
    : optionalUpper(req.body?.institution_code);
  const geoCountry =
    cleanOptionalValue(extra.geo_country) || cleanOptionalValue(req.body?.geo_country) || null;
  const geoCity = cleanOptionalValue(extra.geo_city) || cleanOptionalValue(req.body?.geo_city) || null;
  const location =
    cleanOptionalValue(extra.location) ||
    cleanOptionalValue(req.body?.location) ||
    [geoCity, geoCountry].filter(Boolean).join(", ") ||
    null;
  return {
    username: cleanValue(username),
    institution_code: institutionCode,
    portal_role: normalizeRole(cleanValue(req.body?.portal_role)) || null,
    portal_tab: cleanOptionalValue(req.body?.portal_tab),
    ip_address: getClientIp(req),
    machine_name: getClientMachineName(req),
    user_agent: cleanValue(req.headers["user-agent"]),
    geo_country: geoCountry,
    geo_city: geoCity,
    location,
    request_time: dayjs().format("YYYY-MM-DD HH:mm:ss"),
    ...extra,
    institution_code: institutionCode || extra.institution_code || null,
    geo_country: geoCountry || extra.geo_country || null,
    geo_city: geoCity || extra.geo_city || null,
    location: location || extra.location || null
  };
}

function describeLoginFailureDetail(reason = "", field = "") {
  const normalizedReason = cleanValue(reason).toUpperCase();
  const normalizedField = cleanValue(field).toLowerCase();
  if (normalizedReason === "INVALID_INSTITUTION_CODE") {
    return "Wrong institution code (not registered or inactive)";
  }
  if (normalizedReason === "MISSING_CREDENTIALS") return "Username or password missing";
  if (normalizedReason === "INVALID_USERNAME_FORMAT") return "Username format invalid";
  if (normalizedReason === "PORTAL_ROLE_MISMATCH") return "Portal role does not match account";
  if (normalizedReason === "ACCOUNT_TEMPORARILY_LOCKED") return "Account temporarily locked";
  if (normalizedReason === "PASSWORD_EXPIRED") return "Password expired";
  if (normalizedReason === "INVALID_CREDENTIALS") {
    if (normalizedField === "institution_code") return "Wrong institution code for this username";
    if (normalizedField === "username") return "Wrong username";
    if (normalizedField === "password") return "Wrong password";
    return "Invalid credentials";
  }
  return cleanValue(reason) || "Login failed";
}

function buildRecycleDeleteDetails(req, user, description = "", extra = {}) {
  return {
    deleted_by_user_id: Number(user?.id || 0) || null,
    deleted_by_username: cleanValue(user?.username) || null,
    deleted_by_full_name: cleanValue(user?.full_name) || null,
    deleted_by_role: normalizeRole(user?.role) || null,
    deleted_ip_address: getClientIp(req),
    deleted_machine_name: getClientMachineName(req),
    deleted_user_agent: cleanValue(req.headers["user-agent"]),
    description: cleanValue(description) || null,
    deleted_at: dayjs().format("YYYY-MM-DD HH:mm:ss"),
    ...extra
  };
}

function enforceRateLimit({ bucket, maxRequests, windowMs }) {
  return (req, res, next) => {
    const key = `${bucket}:${getClientIp(req)}`;
    const now = Date.now();
    const windowStart = now - windowMs;
    const history = REQUEST_RATE_TRACKER.get(key) || [];
    const recent = history.filter((stamp) => stamp > windowStart);
    if (recent.length >= maxRequests) {
      const retryMs = Math.max(windowMs - (now - recent[0]), 1000);
      return res.status(429).json({
        error: "Too many requests. Please wait and try again.",
        retry_after_seconds: Math.ceil(retryMs / 1000)
      });
    }
    recent.push(now);
    REQUEST_RATE_TRACKER.set(key, recent);
    if (REQUEST_RATE_TRACKER.size > 5000) {
      for (const [storedKey, stamps] of REQUEST_RATE_TRACKER.entries()) {
        const kept = stamps.filter((stamp) => stamp > windowStart);
        if (!kept.length) REQUEST_RATE_TRACKER.delete(storedKey);
        else REQUEST_RATE_TRACKER.set(storedKey, kept);
      }
    }
    return next();
  };
}

function enforceAccountMutationCooldown() {
  return (req, res, next) => {
    const actorKey = cleanValue(req.user?.id || req.user?.username || "anonymous");
    const key = `acct-mutation:${actorKey}`;
    const now = Date.now();
    const previous = ACCOUNT_MUTATION_TRACKER.get(key) || 0;
    const minIntervalMs = Math.max(ACCOUNT_MUTATION_COOLDOWN_SECONDS, 0) * 1000;
    if (minIntervalMs > 0 && previous && now - previous < minIntervalMs) {
      const retryAfter = Math.ceil((minIntervalMs - (now - previous)) / 1000);
      return res.status(429).json({
        error: "Account mutation cooldown active. Retry shortly.",
        retry_after_seconds: retryAfter
      });
    }
    res.on("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        ACCOUNT_MUTATION_TRACKER.set(key, Date.now());
      }
    });
    return next();
  };
}

// Login/OTP must never return 429 from per-route buckets — global limiter already skips /api/auth/*.
const authLoginRateLimit = skipRateLimit;
const loginIpLimiter = (req, res, next) => {
  const bucket = "auth-login-ip";
  const windowMs = 15 * 60 * 1000;
  const maxRequests = Number(process.env.RATE_LIMIT_LOGIN_IP_MAX || 30);
  const key = `${bucket}:${getClientIp(req)}`;
  const now = Date.now();
  const windowStart = now - windowMs;
  if (!REQUEST_RATE_TRACKER.has(key)) REQUEST_RATE_TRACKER.set(key, []);
  res.on("finish", () => {
    if (res.statusCode >= 400) {
      const history = REQUEST_RATE_TRACKER.get(key) || [];
      history.push(Date.now());
      REQUEST_RATE_TRACKER.set(key, history.filter((stamp) => stamp > windowStart));
    }
  });
  const history = (REQUEST_RATE_TRACKER.get(key) || []).filter((stamp) => stamp > windowStart);
  if (history.length >= maxRequests) {
    return res.status(429).json({
      error: "Too many login attempts from this network. Try again shortly.",
      retry_after_seconds: Math.ceil((windowMs - (now - history[0])) / 1000)
    });
  }
  return next();
};
const otpVerifyRateLimit = skipRateLimit;
const publicWriteRateLimit = enforceRateLimit({
  bucket: "public-write",
  maxRequests: Number(process.env.RATE_LIMIT_PUBLIC_WRITE_MAX || 60),
  windowMs: REQUEST_RATE_WINDOW_MS
});
const publicReadRateLimit = enforceRateLimit({
  bucket: "public-read",
  maxRequests: Number(process.env.RATE_LIMIT_PUBLIC_READ_MAX || 300),
  windowMs: REQUEST_RATE_WINDOW_MS
});
const publicAdmissionLookupRateLimit = enforceRateLimit({
  bucket: "public-admission-lookup",
  maxRequests: Number(process.env.RATE_LIMIT_PUBLIC_ADMISSION_LOOKUP_MAX || 60),
  windowMs: REQUEST_RATE_WINDOW_MS
});
const accountMutationRateLimit = enforceRateLimit({
  bucket: "account-mutation",
  maxRequests: Number(process.env.RATE_LIMIT_ACCOUNT_MUTATION_MAX || 60),
  windowMs: REQUEST_RATE_WINDOW_MS
});
const accountMutationCooldown = enforceAccountMutationCooldown();

function enforcePublicSecurity(req, res, next) {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const compactKeys = Object.keys(body);
  if (compactKeys.length > MAX_PUBLIC_BODY_KEYS) {
    return res.status(400).json({ error: "Request payload has too many fields." });
  }
  const contentType = cleanValue(req.headers["content-type"]).toLowerCase();
  if (contentType && !contentType.includes("application/json")) {
    return res.status(415).json({ error: "Only application/json content type is accepted." });
  }
  const bodySize = Buffer.byteLength(JSON.stringify(req.body || {}), "utf8");
  const maxBodyBytes = Number(process.env.MAX_PUBLIC_BODY_BYTES || 1024 * 1024);
  if (bodySize > maxBodyBytes) {
    return res.status(413).json({ error: "Request payload is too large." });
  }
  return next();
}

function evaluatePasswordStrength(password) {
  const value = cleanValue(password);
  const errors = [];
  if (value.length < PASSWORD_MIN_LENGTH) {
    errors.push(`must be at least ${PASSWORD_MIN_LENGTH} characters`);
  }
  if (!/[A-Z]/.test(value)) {
    errors.push("must contain at least one uppercase letter");
  }
  if (!/[a-z]/.test(value)) {
    errors.push("must contain at least one lowercase letter");
  }
  if (!/\d/.test(value)) {
    errors.push("must contain at least one number");
  }
  if (!/[^A-Za-z0-9]/.test(value)) {
    errors.push("must contain at least one special character");
  }
  return errors;
}

function requireStrongPassword(password, fieldLabel = "password") {
  const errors = evaluatePasswordStrength(password);
  if (errors.length) {
    const label = cleanValue(fieldLabel) || "password";
    return `${label} ${errors.join(", ")}.`;
  }
  return null;
}

function normalizeUsername(username = "") {
  return cleanValue(username).toUpperCase();
}

function validateUsername(username, fieldLabel = "username") {
  const value = normalizeUsername(username);
  if (!value) {
    return `${fieldLabel} is required.`;
  }
  if (value.length < USERNAME_MIN_LENGTH) {
    return `${fieldLabel} must be at least ${USERNAME_MIN_LENGTH} characters.`;
  }
  if (!/^[A-Z0-9._-]+$/.test(value)) {
    return `${fieldLabel} can only include letters, numbers, dot, underscore or dash.`;
  }
  return null;
}

function isPortalIdentifierLoginRole(role) {
  const normalized = normalizeRole(role);
  return [ROLES.LEARNER, ROLES.PARENT, ROLES.BOM, "GUARDIAN"].includes(normalized);
}

function isOtpExemptRole(role) {
  return isPortalIdentifierLoginRole(role);
}

/** Login OTP gate — set IMIS_OTP_DISABLED=1 or IMIS_LOGIN_REQUIRE_OTP=false to bypass (exam period). */
function isLoginOtpRequired() {
  if (parseTruthy(process.env.IMIS_OTP_DISABLED)) return false;
  return parseTruthy(process.env.IMIS_LOGIN_REQUIRE_OTP ?? "true");
}

function loginRequiresInstitutionCode(portalRole) {
  const normalized = normalizeRole(portalRole);
  if (!normalized) return true;
  if (isAnySystemDeveloperRole(normalized)) return false;
  if ([ROLES.TSC, ROLES.MOD].includes(normalized)) return false;
  if (isOtpExemptRole(normalized)) return true;
  return true;
}

async function resolveInstitutionByCode(institutionCode = "") {
  const normalizedCode = cleanValue(institutionCode).toUpperCase();
  if (!normalizedCode) return null;
  const rows = await query(
    `SELECT id, institution_code, institution_name, is_active
     FROM institutions
     WHERE UPPER(institution_code) = ?
     LIMIT 1`,
    [normalizedCode]
  );
  return rows.length ? rows[0] : null;
}

async function userExistsWithUsername(username) {
  const normalizedUsername = cleanValue(username);
  if (!normalizedUsername) return false;
  const rows = await query(
    `SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND is_active = 1 LIMIT 1`,
    [normalizedUsername]
  );
  return rows.length > 0;
}

function validatePortalLoginIdentity(value, fieldLabel = "username") {
  if (!cleanValue(value)) {
    return `${fieldLabel} is required.`;
  }
  return null;
}

async function checkSystemDeveloperAccountCapacity(role) {
  const normalizedRole = normalizeRole(role);
  if (normalizedRole !== ROLES.SYSTEM_DEVELOPER && normalizedRole !== ROLES.SUPER_SYSTEM_DEVELOPER) {
    return { allowed: true, max: SYSTEM_DEVELOPER_MAX_ACCOUNTS, total: null };
  }
  if (normalizedRole === ROLES.SUPER_SYSTEM_DEVELOPER) {
    const superRows = await query(
      `SELECT COUNT(*) AS total
       FROM users
       WHERE role = ?`,
      [ROLES.SUPER_SYSTEM_DEVELOPER]
    );
    const superTotal = Number(superRows[0]?.total || 0);
    if (superTotal >= SUPER_SYSTEM_DEVELOPER_MAX_ACCOUNTS) {
      return { allowed: false, max: SUPER_SYSTEM_DEVELOPER_MAX_ACCOUNTS, total: superTotal };
    }
    return { allowed: true, max: SUPER_SYSTEM_DEVELOPER_MAX_ACCOUNTS, total: superTotal };
  }
  const rows = await query(
    `SELECT COUNT(*) AS total
     FROM users
     WHERE role = ?`,
    [ROLES.SYSTEM_DEVELOPER]
  );
  const total = Number(rows[0]?.total || 0);
  if (total >= SYSTEM_DEVELOPER_MAX_ACCOUNTS) {
    return { allowed: false, max: SYSTEM_DEVELOPER_MAX_ACCOUNTS, total };
  }
  return { allowed: true, max: SYSTEM_DEVELOPER_MAX_ACCOUNTS, total };
}

/** One active Principal/HOI (slot 1) and one Principal/HOI 2 (slot 2) per institution. */
async function checkHeadOfInstitutionInstitutionCapacity(institutionId, role) {
  const normalizedRole = normalizeRole(role);
  const slot1Roles = [ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN];
  const slot2Roles = [ROLES.HEAD_OF_INSTITUTION_2];
  const isSlot1 = slot1Roles.includes(normalizedRole);
  const isSlot2 = slot2Roles.includes(normalizedRole);
  if (!isSlot1 && !isSlot2) {
    return { allowed: true, max: 1, total: null };
  }
  const instId = Number(institutionId || 0);
  if (!instId) {
    return {
      allowed: false,
      max: 1,
      total: 0,
      error: "institution_id is required to register Principal/HOI."
    };
  }
  const rolesToCheck = isSlot2 ? slot2Roles : slot1Roles;
  const roleLabel = isSlot2 ? "Principal / HOI 2" : "Principal / HOI";
  const placeholders = rolesToCheck.map(() => "?").join(", ");
  const rows = await query(
    `SELECT COUNT(*) AS total
     FROM users
     WHERE institution_id = ?
       AND role IN (${placeholders})
       AND is_active = 1`,
    [instId, ...rolesToCheck]
  );
  const total = Number(rows[0]?.total || 0);
  if (total >= 1) {
    const existingRows = await query(
      `SELECT id, full_name, username, role, is_active
       FROM users
       WHERE institution_id = ?
         AND role IN (${placeholders})
       ORDER BY is_active DESC, id DESC
       LIMIT 1`,
      [instId, ...rolesToCheck]
    );
    const existing = existingRows[0] || null;
    const occupant =
      existing && existing.full_name
        ? ` (${existing.full_name}, username: ${existing.username || "—"})`
        : "";
    return {
      allowed: false,
      max: 1,
      total,
      existing_user_id: existing?.id || null,
      error: `This institution already has a ${roleLabel} account${occupant}. Register Principal / HOI and Principal / HOI 2 as separate accounts with different usernames.`
    };
  }
  return { allowed: true, max: 1, total };
}

async function getHoiAdminSlotStatus(institutionId) {
  const instId = Number(institutionId || 0);
  if (!instId) {
    return {
      slot1: { allowed: false, label: "Principal / HOI", occupied: false },
      slot2: { allowed: false, label: "Principal / HOI 2", occupied: false }
    };
  }
  const slot1 = await checkHeadOfInstitutionInstitutionCapacity(instId, ROLES.HEAD_OF_INSTITUTION);
  const slot2 = await checkHeadOfInstitutionInstitutionCapacity(instId, ROLES.HEAD_OF_INSTITUTION_2);
  return {
    slot1: {
      label: "Principal / HOI",
      allowed: slot1.allowed,
      occupied: !slot1.allowed,
      total: slot1.total
    },
    slot2: {
      label: "Principal / HOI 2",
      allowed: slot2.allowed,
      occupied: !slot2.allowed,
      total: slot2.total
    }
  };
}

async function findInstitutionUsernameOwner(institutionId, username) {
  const rows = await query(
    `SELECT id, username, full_name, role, is_active
     FROM users
     WHERE institution_id = ?
       AND UPPER(username) = ?
     LIMIT 1`,
    [Number(institutionId || 0), normalizeUsername(username)]
  );
  return rows[0] || null;
}

function formatRoleLabel(role = "") {
  const normalized = normalizeRole(role);
  if (normalized === ROLES.HEAD_OF_INSTITUTION_2) return "Principal / HOI 2";
  if (normalized === ROLES.HEAD_OF_INSTITUTION || normalized === ROLES.ADMIN) return "Principal / HOI";
  return normalized.replace(/_/g, " ");
}

function buildInstitutionUsernameConflictError(existingUser, requestedRole = "") {
  const roleLabel = formatRoleLabel(existingUser?.role);
  const name = cleanValue(existingUser?.full_name) || "another user";
  const username = cleanValue(existingUser?.username) || "";
  const activeNote = Number(existingUser?.is_active) === 0 ? " (inactive account)" : "";
  const requestedLabel = formatRoleLabel(requestedRole);
  if (
    [ROLES.HEAD_OF_INSTITUTION, ROLES.HEAD_OF_INSTITUTION_2, ROLES.ADMIN].includes(normalizeRole(existingUser?.role)) &&
    [ROLES.HEAD_OF_INSTITUTION, ROLES.HEAD_OF_INSTITUTION_2].includes(normalizeRole(requestedRole))
  ) {
    return `Username "${username}" is already used by ${name} (${roleLabel})${activeNote}. Principal / HOI and Principal / HOI 2 must use different usernames — e.g. hoi1 and hoi2.`;
  }
  return `The same username exists in this institution. Choose a different username.`;
}

const PEOPLE_DELETE_ENTITY_TABLES = new Set(["learners", "users"]);

function normalizeDateTime(value) {
  if (!value) return null;
  const parsed = dayjs(value);
  if (!parsed.isValid()) return null;
  return parsed.format("YYYY-MM-DD HH:mm:ss");
}

function isAccountLocked(user) {
  if (!user || typeof user !== "object") return false;
  if (isSuperSystemDeveloperRole(user.role)) return false;
  const lockedUntil = normalizeDateTime(user.locked_until);
  if (!lockedUntil) return false;
  return dayjs(lockedUntil).isAfter(dayjs());
}

async function recordFailedLoginAttempt(user = {}) {
  const userId = Number(user.id || 0);
  const institutionId = Number(user.institution_id || 0);
  if (isSuperSystemDeveloperRole(user.role)) {
    return { attempts: 0, remainingAttempts: LOGIN_MAX_ATTEMPTS, lockedUntil: null };
  }
  if (!userId) {
    return { attempts: 0, remainingAttempts: LOGIN_MAX_ATTEMPTS, lockedUntil: null };
  }
  const nextAttempts = Number(user.failed_login_attempts || 0) + 1;
  const shouldLock = nextAttempts >= LOGIN_MAX_ATTEMPTS;
  const lockedUntil = shouldLock
    ? dayjs().add(LOGIN_LOCKOUT_MINUTES, "minute").format("YYYY-MM-DD HH:mm:ss")
    : null;
  const sql = institutionId
    ? `UPDATE users
       SET failed_login_attempts = ?, last_failed_login_at = NOW(), locked_until = ?
       WHERE id = ? AND institution_id = ?`
    : `UPDATE users
       SET failed_login_attempts = ?, last_failed_login_at = NOW(), locked_until = ?
       WHERE id = ?`;
  const params = institutionId
    ? [nextAttempts, lockedUntil, userId, institutionId]
    : [nextAttempts, lockedUntil, userId];
  await query(sql, params);
  return {
    attempts: nextAttempts,
    remainingAttempts: Math.max(LOGIN_MAX_ATTEMPTS - nextAttempts, 0),
    lockedUntil
  };
}

async function resetLoginFailureState(userId, institutionId = 0) {
  const uid = Number(userId || 0);
  if (!uid) return;
  const iid = Number(institutionId || 0);
  if (iid) {
    await query(
      `UPDATE users
       SET failed_login_attempts = 0, locked_until = NULL
       WHERE id = ? AND institution_id = ?`,
      [uid, iid]
    );
    return;
  }
  await query(
    `UPDATE users
     SET failed_login_attempts = 0, locked_until = NULL
     WHERE id = ?`,
    [uid]
  );
}

async function getActiveUserSecurityState(username, institutionCode = "") {
  const normalizedUsername = cleanValue(username);
  const normalizedCode = cleanValue(institutionCode).toUpperCase();
  if (normalizedCode) {
    const rows = await query(
      `SELECT u.id, u.role, u.institution_id, u.failed_login_attempts, u.locked_until, u.is_suspended, u.suspended_reason
       FROM users u
       INNER JOIN institutions i ON i.id = u.institution_id
       WHERE LOWER(u.username) = LOWER(?)
         AND UPPER(i.institution_code) = ?
         AND u.is_active = 1
         ORDER BY u.id DESC
         LIMIT 1`,
      [normalizedUsername, normalizedCode]
    );
    return rows.length ? rows[0] : null;
  }
  const rows = await query(
    `SELECT id, role, institution_id, failed_login_attempts, locked_until, is_suspended, suspended_reason
     FROM users
     WHERE LOWER(username) = LOWER(?) AND is_active = 1
     ORDER BY id DESC
     LIMIT 1`,
    [normalizedUsername]
  );
  return rows.length ? rows[0] : null;
}

async function purgeExpiredRecycleBinItems() {
  if (ALLOW_RECYCLE_PHYSICAL_PURGE) {
    await query(
      `UPDATE recycle_bin_items
       SET status = 'DELETED',
           permanently_deleted_at = NOW()
       WHERE status = 'TRASHED'
         AND deleted_at <= DATE_SUB(NOW(), INTERVAL ${ENTERPRISE_RECYCLE_RETENTION_YEARS} YEAR)`
    );
    await query(
      `DELETE FROM recycle_bin_items
       WHERE status = 'DELETED'
         AND hidden_for_roles_json IS NOT NULL
         AND permanently_deleted_at IS NOT NULL
         AND permanently_deleted_at <= DATE_SUB(NOW(), INTERVAL 7 YEAR)`
    );
    return;
  }
  await applyRecycleRetentionPolicy(query);
}

async function normalizeLegacyRecycleBinVisibility() {
  await query(
    `UPDATE recycle_bin_items
     SET hidden_for_roles_json = JSON_ARRAY('ADMIN', 'HEAD_OF_INSTITUTION', 'HEAD_OF_INSTITUTION_2')
     WHERE status = 'DELETED'
       AND hidden_for_roles_json IS NULL`
  );
}

function parseHiddenRoles(value) {
  const parsed = parseStoredJson(value);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((item) => normalizeRole(item))
    .filter(Boolean);
}

function parseArchivedRecycleMeta(value) {
  const payload = parseStoredJson(value);
  if (!payload || typeof payload !== "object") return {};
  const meta = payload.__recycle_meta;
  if (!meta || typeof meta !== "object") return {};
  return meta;
}

function roleHiddenFromItem(role, recycleItem) {
  const normalizedRole = normalizeRole(role);
  const hiddenRoles = parseHiddenRoles(recycleItem?.hidden_for_roles_json);
  return hiddenRoles.includes(normalizedRole);
}

/** Institution roles must not see recycler entries authored by Super/System developers. */
function shouldRecycleBinEntryExposeDeleterViewer(actorRole, recycleItemRow) {
  const role = normalizeRole(actorRole);
  if (isAnySystemDeveloperRole(role)) {
    return true;
  }
  const meta = parseArchivedRecycleMeta(recycleItemRow?.archived_payload_json);
  const deletedByRole = normalizeRole(meta?.deleted_by_role || "");
  if (
    deletedByRole === ROLES.SUPER_SYSTEM_DEVELOPER ||
    deletedByRole === ROLES.SYSTEM_DEVELOPER
  ) {
    return false;
  }
  return true;
}

function verifyThreeStepDeleteConfirm(confirmations = []) {
  if (!Array.isArray(confirmations) || confirmations.length < 3) {
    return false;
  }
  const expected = ["YES", "CONFIRM", "DELETE"];
  return expected.every((step, index) => cleanValue(confirmations[index]).toUpperCase() === step);
}

async function recordOtpFailure(identity) {
  const activeRows = await query(
    `SELECT id, verify_attempts, max_attempts
     FROM otp_sessions
     WHERE identity_value = ? AND is_used = 0 AND expires_at > NOW()
     ORDER BY id DESC
     LIMIT 1`,
    [cleanValue(identity)]
  );
  if (!activeRows.length) {
    return null;
  }
  const active = activeRows[0];
  const attempts = Number(active.verify_attempts || 0) + 1;
  await query(
    `UPDATE otp_sessions
     SET verify_attempts = ?, last_attempt_at = NOW()
     WHERE id = ?`,
    [attempts, active.id]
  );
  return {
    attempts,
    remainingAttempts: null,
    exhausted: false
  };
}

async function recordOtpSuccess(sessionId) {
  const numericId = Number(sessionId || 0);
  if (!numericId) return;
  await query(
    `UPDATE otp_sessions
     SET verify_attempts = 0, last_attempt_at = NOW()
     WHERE id = ?`,
    [numericId]
  );
}

function checkOtpRequestCooldown(identity) {
  const key = cleanValue(identity).toLowerCase();
  if (!key || OTP_RESEND_COOLDOWN_SECONDS <= 0) {
    return { allowed: true, remainingSeconds: 0 };
  }
  const now = Date.now();
  const previous = OTP_REQUEST_TRACKER.get(key) || 0;
  const cooldownMs = OTP_RESEND_COOLDOWN_SECONDS * 1000;
  if (previous && now - previous < cooldownMs) {
    const remaining = Math.ceil((cooldownMs - (now - previous)) / 1000);
    return { allowed: false, remainingSeconds: remaining };
  }
  OTP_REQUEST_TRACKER.set(key, now);
  return { allowed: true, remainingSeconds: 0 };
}

function isOtpChannelConfigured(channel) {
  const normalized = cleanValue(channel).toLowerCase();
  if (!normalized || normalized === "console") {
    return true;
  }
  const smtpReady = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  const smsReady = Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_FROM
  );
  if (normalized === "email") {
    return smtpReady;
  }
  if (normalized === "sms") {
    return smsReady;
  }
  if (normalized === "sms_email") {
    return smtpReady && smsReady;
  }
  return false;
}

function resolveCounty({ countyCode, countyName }) {
  const byCode = countyCode ? COUNTY_BY_CODE[padThree(countyCode)] : null;
  if (byCode) return byCode;
  if (!countyName) return null;
  return COUNTIES.find((item) => item.name.toLowerCase() === countyName.toLowerCase()) || null;
}

function resolveInstitutionCategory({ categoryCode, categoryLabel }) {
  const normalizedCode = cleanValue(categoryCode).toUpperCase();
  if (normalizedCode) {
    const byCode = INSTITUTION_CATEGORIES.find((item) => item.code === normalizedCode);
    if (byCode) return byCode;
  }
  if (!categoryLabel) return null;
  return INSTITUTION_CATEGORY_BY_LABEL[categoryLabel.toLowerCase()] || null;
}

function getPostalDetails(postalCode) {
  const normalized = cleanValue(postalCode);
  if (!normalized) return null;
  return KENYA_POSTAL_CODES.find((item) => item.postal_code === normalized) || null;
}

async function nextInstitutionCode({ countyCode, categoryCode, subCountyName = "", subCountyAbbrev = "" } = {}) {
  const subAbbrev = cleanValue(subCountyAbbrev).toUpperCase() || buildSubCountyAbbrev(subCountyName);
  if (subAbbrev) {
    const prefix = buildSchoolInstitutionCodePrefix({
      countyCode,
      subCountyAbbrev: subAbbrev,
      categoryCode
    });
    if (prefix) {
      const rows = await query(
        "SELECT institution_code FROM institutions WHERE institution_code LIKE ?",
        [`${prefix}%`]
      );
      const next = rows.reduce((maxSerial, row) => {
        const rawCode = cleanValue(row?.institution_code);
        const parts = rawCode.split("/");
        const serial = Number(parts[3] || 0);
        return Number.isFinite(serial) && serial > maxSerial ? serial : maxSerial;
      }, 0) + 1;
      return `${prefix}${padInstitutionSerial(next)}`;
    }
  }
  const legacyPrefix = `${countyCode}/${categoryCode}/`;
  const rows = await query(
    "SELECT institution_code FROM institutions WHERE institution_code LIKE ?",
    [`${legacyPrefix}%`]
  );
  const next = rows.reduce((maxSerial, row) => {
    const rawCode = cleanValue(row?.institution_code);
    const parts = rawCode.split("/");
    const serial = Number(parts[2] || 0);
    return Number.isFinite(serial) && serial > maxSerial ? serial : maxSerial;
  }, 0) + 1;
  return `${legacyPrefix}${padThree(next)}`;
}

function formatLearnerSerial(serialNumber) {
  return formatLearnerSchoolIdentity(serialNumber);
}

function normalizeAdmissionSeed(seedValue = "") {
  return String(seedValue || "")
    .trim()
    .replace(/[^a-z0-9/-]/gi, "")
    .slice(0, 48)
    .toUpperCase();
}

function extractLinGradePart(grade = "", formName = "") {
  const level = String(grade || formName || "").trim();
  const match = level.match(/(\d+)/);
  if (match) return match[1];
  const lower = level.toLowerCase();
  if (lower.includes("play")) return "PG";
  if (lower === "pp1") return "PP1";
  if (lower === "pp2") return "PP2";
  return "";
}

function streamInitialLetter(stream = "") {
  const value = String(stream || "").trim();
  return value ? value.charAt(0).toUpperCase() : "";
}

function buildLinSerialSeed({ grade = "", form_name = "", stream = "", sequence = 0 } = {}) {
  const gradePart = extractLinGradePart(grade, form_name);
  const streamPart = streamInitialLetter(stream);
  const seqToken = String(Math.max(Number(sequence) || 0, 1)).padStart(3, "0");
  if (gradePart && streamPart) return `LIN/${gradePart}/${streamPart}/${seqToken}`;
  if (gradePart) return `LIN/${gradePart}/${seqToken}`;
  return `LIN/${seqToken}`;
}

function admissionRegisterGradeSortRank(row = {}) {
  const label = String(row.grade || row.form_name || "").trim();
  const match = label.match(/(\d+|PP1|PP2|PG)/i);
  if (!match) return 0;
  const token = match[1].toUpperCase();
  if (token === "PG") return 0;
  if (token === "PP1") return 1;
  if (token === "PP2") return 2;
  return Number(token) || 0;
}

function sortLearnerRegisterRows(rows = []) {
  return [...rows].sort((a, b) => {
    const gradeDiff = admissionRegisterGradeSortRank(b) - admissionRegisterGradeSortRank(a);
    if (gradeDiff !== 0) return gradeDiff;
    const streamA = String(a.stream || "").trim().toLowerCase();
    const streamB = String(b.stream || "").trim().toLowerCase();
    if (streamA !== streamB) return streamA.localeCompare(streamB);
    return String(a.full_name || "")
      .trim()
      .toLowerCase()
      .localeCompare(String(b.full_name || "").trim().toLowerCase());
  });
}

function formatAdmissionRegisterGroupLabel(gradeLabel = "", streamLabel = "") {
  const gradeMatch = String(gradeLabel || "").match(/(\d+|PP1|PP2|PG)/i);
  const gradePart = gradeMatch
    ? `GRADE ${gradeMatch[1].toUpperCase()}`
    : String(gradeLabel || "GRADE").trim().toUpperCase() || "GRADE";
  const stream = String(streamLabel || "").trim();
  if (!stream || stream === "—") return gradePart;
  return `${gradePart}-${stream.toUpperCase()}`;
}

function buildAdmissionRegisterScopedDocumentTitle(query = {}) {
  const scope = cleanValue(query.scope || query.admission_scope || "whole").toLowerCase();
  const gradeForm = cleanValue(query.grade_form || query.gradeForm || query.grade || "");
  const stream = cleanValue(query.stream || "");
  const learnerName = cleanValue(query.learner_name || query.learnerName || "");
  if (scope === "learner" && learnerName) {
    return `${learnerName.toUpperCase()} — LEARNER REGISTER`;
  }
  if (["gradeform", "class", "stream"].includes(scope) && gradeForm) {
    const gradeMatch = String(gradeForm).match(/(\d+|PP1|PP2|PG)/i);
    const gradePart = gradeMatch
      ? `GRADE ${gradeMatch[1].toUpperCase()}`
      : String(gradeForm).trim().toUpperCase();
    if ((scope === "class" || scope === "stream") && stream) {
      return `${gradePart} ${stream.toUpperCase()} MASTER REGISTER`;
    }
    return `${gradePart} MASTER REGISTER`;
  }
  return "LEARNERS MASTER REGISTER";
}

function admissionRegisterScopedFileBase(query = {}) {
  return buildAdmissionRegisterScopedDocumentTitle(query)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    || "learners-master-register";
}

function mapLearnerRegisterRow(row = {}, groupSeq = 1) {
  const lin =
    cleanValue(row.learner_system_id) ||
    buildLinSerialSeed({
      grade: row.grade,
      form_name: row.form_name,
      stream: row.stream,
      sequence: groupSeq
    });
  let admNo = cleanValue(row.admission_number);
  if (/^LIN-\d+$/i.test(admNo)) admNo = admNo.toUpperCase();
  return {
    no: groupSeq,
    learner_name: cleanValue(row.full_name) || "—",
    upi: [row.upi_number, row.assessment_number].map((v) => cleanValue(v)).filter(Boolean).join(" / ") || "—",
    birth_cert: cleanValue(row.birth_certificate_number) || "—",
    lin,
    adm_no: admNo || "—",
    parent: cleanValue(row.parent_full_name) || "—",
    mobile: cleanValue(row.parent_phone) || "—",
    residence: cleanValue(row.residence || row.parent_residence) || "—",
    status: cleanValue(row.status) || "—"
  };
}

async function resolveAdmissionRegisterDocumentTitle(institutionId = 0, totalCount = 0, academicYear = "") {
  let institutionName = "Institution";
  if (institutionId) {
    const instRows = await query(`SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`, [institutionId]);
    institutionName = cleanValue(instRows[0]?.institution_name) || institutionName;
  }
  const year =
    cleanValue(academicYear) ||
    `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`;
  const total = Math.max(Number(totalCount) || 0, 0);
  return `${String(institutionName).trim().toUpperCase()} LEARNERS MASTER REGISTER-${year}-total ${total}`;
}

function isJoelOminoInstitutionRecord(meta = {}) {
  const name = String(meta.institution_name || "").toLowerCase();
  return Number(meta.institution_id) === 3 || /joel\s*omino/.test(name);
}

function isWanyamaInstitutionRecord(meta = {}) {
  const name = String(meta.institution_name || "").toLowerCase();
  const code = String(meta.institution_code || "").trim();
  return Number(meta.institution_id) === 4 || code === "043/CS/001" || /wanyama/.test(name);
}

function applyRegisterLetterheadContactDefaults(meta = {}) {
  if (isJoelOminoInstitutionRecord(meta)) {
    return {
      ...meta,
      phone: "0748-747-167",
      email: "joelominopri06@yahoo.com",
      institution_phones: ["0748-747-167"],
      institution_emails: ["joelominojuniorschool@gmail.com", "joelominopri06@yahoo.com"],
      postal_address: "P.O. Box 4286-40100, Kisumu",
      po_box: "PO BOX 4286-40100",
      town: "KISUMU",
      institution_code: cleanValue(meta.institution_code) || "042/CS/001",
      principal_hoi_name: cleanValue(meta.principal_hoi_name) || "Mrs. Veronica Otieno",
      letterhead_file_path: cleanValue(meta.letterhead_file_path) || "/images/joel-omino-logo.png"
    };
  }
  if (isWanyamaInstitutionRecord(meta)) {
    const phones = Array.isArray(meta.institution_phones) && meta.institution_phones.length
      ? meta.institution_phones
      : ["0720739573", "0143441781"];
    const emails = Array.isArray(meta.institution_emails) && meta.institution_emails.length
      ? meta.institution_emails
      : ["wanyamaprimary@gmail.com", "wanyamajuniorschool@gmail.com"];
    return {
      ...meta,
      institution_motto: cleanValue(meta.institution_motto) || "Strive to Excel",
      institution_phones: phones,
      institution_emails: emails,
      phone: phones[0],
      email: emails[0],
      postal_address: cleanValue(meta.postal_address) || "P. O. BOX 243-40305; MBITA",
      po_box: cleanValue(meta.po_box) || "PO BOX 243-40305",
      town: cleanValue(meta.town) || "MBITA",
      letterhead_file_path: cleanValue(meta.letterhead_file_path) || "/images/wanyama-school-logo.png",
      institution_code: cleanValue(meta.institution_code) || "043/CS/001"
    };
  }
  return meta;
}

async function buildInstitutionLetterheadBootstrap(institutionId = 0) {
  const scopedId = Number(institutionId) || 0;
  if (!scopedId) return {};
  try {
    const profileRow = await getInstitutionProfile(query, scopedId);
    if (!profileRow) return {};
    const meta = buildLetterheadBootstrapMeta(profileRow);
    return applyRegisterLetterheadContactDefaults({
      ...meta,
      institution_id: scopedId
    });
  } catch (_) {
    return {};
  }
}

async function resolveRegisterPrincipalHoiName(institutionId = 0, institutionName = "") {
  if (!institutionId) return "";
  try {
    const rows = await query(
      `SELECT full_name, role FROM users
       WHERE institution_id = ?
         AND full_name IS NOT NULL AND TRIM(full_name) != ''
         AND (status IS NULL OR status = '' OR LOWER(status) IN ('active', 'approved'))
         AND role IN ('HEAD_OF_INSTITUTION', 'ADMIN', 'HEAD_OF_INSTITUTION_2')
       ORDER BY CASE role
         WHEN 'HEAD_OF_INSTITUTION' THEN 1
         WHEN 'ADMIN' THEN 2
         WHEN 'HEAD_OF_INSTITUTION_2' THEN 3
         ELSE 9 END, id ASC
       LIMIT 1`,
      [institutionId]
    );
    const name = cleanValue(rows[0]?.full_name);
    if (name) return name;
  } catch (_) {
    /* users lookup optional */
  }
  if (isJoelOminoInstitutionRecord({ institution_id: institutionId, institution_name: institutionName })) {
    return "Mrs. Veronica Otieno";
  }
  return "";
}

async function loadInstitutionRegisterHeaderMeta(institutionId = 0, queryMeta = {}) {
  const cols = await getExistingColumns("institutions", [
    "institution_name",
    "institution_code",
    "email",
    "phone",
    "postal_address",
    "postal_code",
    "town",
    "county",
    "letterhead_file_path",
    "watermark_file_path"
  ]);
  const selectCols = cols.length ? cols.join(", ") : "institution_name";
  const instRows = institutionId
    ? await query(`SELECT ${selectCols} FROM institutions WHERE id = ? LIMIT 1`, [institutionId])
    : [];
  const inst = instRows[0] || {};
  if (!institutionId && !cleanValue(inst.institution_name)) return null;

  const postalCode = cleanValue(inst.postal_code || "");
  const postalAddress = cleanValue(inst.postal_address || "");
  const poBox = formatInstitutionPoBox(postalAddress, postalCode);
  const postalDetails = postalCode ? getPostalDetails(postalCode) : null;

  const month = new Date().getMonth() + 1;
  const defaultTerm = month >= 1 && month <= 4 ? "Term One" : month <= 8 ? "Term Two" : "Term Three";
  const academicYear =
    cleanValue(queryMeta.academic_year || queryMeta.academicYear || "") ||
    `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`;
  const totalCount = Math.max(Number(queryMeta.total_count) || 0, 0);
  const serialNo =
    cleanValue(queryMeta.serial_no || "") ||
    `LMR-${institutionId || 0}-${String(academicYear).replace(/\//g, "")}-${totalCount}`;
  const publicBase = String(process.env.IMIS_PUBLIC_BASE_URL || "https://www.theimis.com").replace(/\/+$/, "");
  const verifyUrl = `${publicBase}/verify/${encodeURIComponent(serialNo)}`;
  let qrDataUrl = null;
  try {
    const { buildQrDataUrlForVerifyUrl } = require("../services/meritDocumentSerialService");
    qrDataUrl = await buildQrDataUrlForVerifyUrl(verifyUrl);
  } catch (_) {
    qrDataUrl = null;
  }
  const principalHoiName = await resolveRegisterPrincipalHoiName(
    Number(institutionId) || 0,
    cleanValue(inst.institution_name) || ""
  );
  let profileMeta = {};
  try {
    const profileRow = await getInstitutionProfile(query, Number(institutionId) || 0);
    if (profileRow) profileMeta = buildLetterheadBootstrapMeta(profileRow);
  } catch (_) {
    profileMeta = {};
  }
  const mergedPostalAddress = cleanValue(profileMeta.postal_address || postalAddress);
  const mergedPoBox = cleanValue(profileMeta.po_box) || poBox;
  const mergedTown = (
    cleanValue(profileMeta.town)
    || extractTownFromPostalAddress(mergedPostalAddress)
    || cleanValue(inst.town)
    || cleanValue(postalDetails?.town)
    || cleanValue(inst.county)
    || "KISUMU"
  ).toUpperCase();
  return applyRegisterLetterheadContactDefaults({
    institution_id: Number(institutionId) || 0,
    institution_name: cleanValue(inst.institution_name) || "Institution",
    institution_code: cleanValue(inst.institution_code) || "",
    phone: cleanValue(profileMeta.phone || inst.phone) || "",
    email: cleanValue(profileMeta.email || inst.email) || "",
    institution_motto: cleanValue(profileMeta.institution_motto) || "",
    institution_phones: profileMeta.institution_phones || [],
    institution_emails: profileMeta.institution_emails || [],
    po_box: mergedPoBox,
    postal_address: mergedPostalAddress,
    town: mergedTown,
    document_title: cleanValue(queryMeta.document_title || "") || "LEARNERS MASTER REGISTER",
    academic_year: academicYear,
    term: cleanValue(queryMeta.term || "") || defaultTerm,
    total_count: totalCount,
    letterhead_file_path: cleanValue(profileMeta.letterhead_file_path || inst.letterhead_file_path || ""),
    watermark_file_path: "",
    serial_no: serialNo,
    verify_url: verifyUrl,
    qr_data_url: qrDataUrl,
    principal_hoi_name: principalHoiName
  });
}

function buildAdmissionRegisterExportFilter(query = {}) {
  let scope = cleanValue(query.scope || query.admission_scope || "whole").toLowerCase();
  const gradeForm = cleanValue(query.grade_form || query.gradeForm || query.grade || "");
  const stream = cleanValue(query.stream || "");
  const learnerId = Number(query.learner_id || query.learnerId || 0);
  if (gradeForm && scope === "whole" && !learnerId) {
    scope = stream ? "stream" : "gradeform";
  }
  const parts = [];
  const params = [];

  if (scope === "learner" && learnerId > 0) {
    parts.push(" AND id = ?");
    params.push(learnerId);
  }
  if (gradeForm && ["gradeform", "class", "stream"].includes(scope)) {
    parts.push(" AND (grade = ? OR form_name = ?)");
    params.push(gradeForm, gradeForm);
  }
  if (stream && ["class", "stream"].includes(scope)) {
    parts.push(" AND LOWER(TRIM(COALESCE(stream, ''))) = LOWER(?)");
    params.push(stream);
  }

  return { where: parts.join(""), params, scope, gradeForm, stream };
}

function buildAdmissionRegisterGroupedSections(rows = []) {
  const sorted = sortLearnerRegisterRows(rows);
  const sections = [];
  let current = null;
  let groupSeq = 0;
  sorted.forEach((row) => {
    const gradeLabel = cleanValue(row.grade || row.form_name) || "-";
    const streamLabel = cleanValue(row.stream) || "—";
    const groupKey = `${gradeLabel}|||${streamLabel}`;
    if (!current || current.key !== groupKey) {
      current = {
        key: groupKey,
        label: formatAdmissionRegisterGroupLabel(gradeLabel, streamLabel),
        rows: [],
        total: 0
      };
      sections.push(current);
      groupSeq = 0;
    }
    groupSeq += 1;
    current.rows.push(mapLearnerRegisterRow(row, groupSeq));
    current.total += 1;
  });
  return sections;
}

function formatLearnerRegisterExportRows(rows = []) {
  const sections = buildAdmissionRegisterGroupedSections(rows);
  const flat = [];
  sections.forEach((section) => {
    flat.push({
      NO: section.label,
      "Learner name": "",
      "UPI / Assessment No.": "",
      "Birth cert. No.": "",
      LIN: "",
      "ADM No.": "",
      "Parent/Guardian": "",
      Mobile: "",
      Residence: "",
      Status: ""
    });
    section.rows.forEach((row) => {
      flat.push({
        NO: row.no,
        "Learner name": row.learner_name,
        "UPI / Assessment No.": row.upi,
        "Birth cert. No.": row.birth_cert,
        LIN: row.lin,
        "ADM No.": row.adm_no,
        "Parent/Guardian": row.parent,
        Mobile: row.mobile,
        Residence: row.residence,
        Status: row.status
      });
    });
    flat.push({
      NO: `Total learners: ${section.total}`,
      "Learner name": "",
      "UPI / Assessment No.": "",
      "Birth cert. No.": "",
      LIN: "",
      "ADM No.": "",
      "Parent/Guardian": "",
      Mobile: "",
      Residence: "",
      Status: ""
    });
  });
  return flat;
}

async function nextLinAdmissionSequence(institutionId = 0) {
  const scopedId = Number(institutionId || 0);
  if (!scopedId) return 1;
  const rows = await query(
    `SELECT admission_number
     FROM learners
     WHERE institution_id = ?
     ORDER BY id ASC
     LIMIT 50000`,
    [scopedId]
  );
  let maxSerial = 0;
  rows.forEach((row) => {
    const admissionNumber = cleanValue(row?.admission_number || "").toUpperCase();
    const linMatch = admissionNumber.match(/^LIN-(\d+)$/);
    const legacyMatch = admissionNumber.match(/(\d+)\s*$/);
    const value = Number(linMatch?.[1] || legacyMatch?.[1] || 0);
    if (Number.isFinite(value) && value > maxSerial) maxSerial = value;
  });
  if (!maxSerial) {
    const [countRow] = await query(
      `SELECT COUNT(*) AS total FROM learners WHERE institution_id = ?`,
      [scopedId]
    );
    maxSerial = Number(countRow?.total || 0);
  }
  return maxSerial + 1;
}

async function nextAdmissionNumber({ institutionId, seed = "", grade = "", form_name = "", stream = "" } = {}) {
  const sequence = await nextLinAdmissionSequence(institutionId);
  const admission_number = `LIN-${String(sequence).padStart(3, "0")}`;
  const lin_serial_seed = buildLinSerialSeed({
    grade: grade || seed,
    form_name,
    stream,
    sequence
  });
  return {
    admission_number,
    lin_serial_seed,
    sequence,
    seed: lin_serial_seed
  };
}

function generateStrongPassword(length = 12) {
  const charset = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$%&*!";
  const targetLength = Math.max(Number(length) || 12, PASSWORD_MIN_LENGTH);
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let output = "";
    for (let index = 0; index < targetLength; index += 1) {
      output += charset.charAt(Math.floor(Math.random() * charset.length));
    }
    if (!requireStrongPassword(output)) {
      return output;
    }
  }
  return `Aa1!${uuidv4().replace(/-/g, "").slice(0, Math.max(targetLength - 4, 8))}`;
}

function portalRoleMatchesLoginSelection(requestedRole, accountRole) {
  const requested = normalizeRole(requestedRole);
  const account = normalizeRole(accountRole);
  if (!requested) return true;
  if (requested === account) return true;
  const hoiPrincipalGroup = new Set([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]);
  if (hoiPrincipalGroup.has(requested) && hoiPrincipalGroup.has(account)) return true;
  if (normalizeRole(requested) === ROLES.HEAD_OF_INSTITUTION_2 && normalizeRole(account) === ROLES.HEAD_OF_INSTITUTION_2) {
    return true;
  }
  if (requested === ROLES.ICT_MANAGER && account === ROLES.ICT_MANAGER) return true;
  if (
    requested === ROLES.SUPER_SYSTEM_DEVELOPER &&
    account === ROLES.SUPER_SYSTEM_DEVELOPER
  ) {
    return true;
  }
  return false;
}

function canRegisterInstitution(user) {
  if (isPrimarySuperSystemDeveloperUser(user)) return true;
  const role = normalizeRole(user?.role);
  if (role === ROLES.SUPER_SYSTEM_DEVELOPER) return true;
  if (!isAnySystemDeveloperRole(role)) return false;
  const username = cleanValue(user?.username || "");
  return username === "ANYAMA254" || isRegisteredSuperSystemDeveloperUser(user) || isSuperSystemDeveloperUsername(username);
}

function canRegisterPrivilegedUsers(user) {
  return isAnySystemDeveloperRole(user?.role);
}

function canRegisterInstitutionUsers(user) {
  const role = normalizeRole(user?.role);
  return [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.SYSTEM_ADMINISTRATOR, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.HEAD_OF_INSTITUTION_2].includes(role);
}

function getAssignableRolesForActor(user) {
  const role = normalizeRole(user?.role);
  if (role === ROLES.SUPER_SYSTEM_DEVELOPER) {
    return [...PUBLIC_ROLE_OPTIONS];
  }
  if (role === ROLES.SYSTEM_DEVELOPER) {
    return PUBLIC_ROLE_OPTIONS.filter((item) => item !== ROLES.SUPER_SYSTEM_DEVELOPER);
  }
  if (role === ROLES.SYSTEM_ADMINISTRATOR) {
    return PUBLIC_ROLE_OPTIONS.filter(
      (item) => ![ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER].includes(item)
    );
  }
  if ([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.HEAD_OF_INSTITUTION_2].includes(role)) {
    return getInstitutionUserRegistrationRoleValues();
  }
  return [];
}

function getInstitutionAdminAssignableRolesForActor(user) {
  const role = normalizeRole(user?.role);
  if (isAnySystemDeveloperRole(role)) {
    return getInstitutionAdminRegistrationRoleValues();
  }
  if ([ROLES.HEAD_OF_INSTITUTION, ROLES.HEAD_OF_INSTITUTION_2].includes(role)) {
    return [ROLES.DEPUTY_HEAD_OF_INSTITUTION, ROLES.ICT_MANAGER];
  }
  return [];
}

async function tryCommsRelayWelcomeSms({ phone, body, institutionId }) {
  if (!phone || !body || !institutionId) return { ok: false, error: "missing phone or institution" };
  try {
    const { ensureInstitutionComms, queueStaffSms } = require("../services/comms/commsService");
    await ensureInstitutionComms(query, institutionId);
    const result = await queueStaffSms(query, {
      institutionId,
      staffRecipients: [{ phone, name: "Recipient" }],
      body,
      priority: "high"
    });
    const sent = (result.messageIds || []).length > 0;
    return sent ? { ok: true } : { ok: false, error: "comms relay queue returned no message ids" };
  } catch (err) {
    return { ok: false, error: err?.message || "comms relay failed" };
  }
}

async function dispatchCredentialNotice({ email, phone, subject, message, html, preheader, smsText, institutionId }) {
  const report = { emailSent: false, smsSent: false, errors: [] };
  const smsBody = String(smsText || message || "").trim();

  if (email && (message || html)) {
    try {
      await sendTransactionalEmail({
        to: email,
        subject,
        text: message || "",
        html: html || undefined,
        preheader: preheader || undefined
      });
      report.emailSent = true;
    } catch (error) {
      report.errors.push(`Email not sent: ${error.message}`);
    }
  }

  if (phone && smsBody) {
    if (smsChannelReady()) {
      try {
        await sendTransactionalSms({ to: phone, text: smsBody, skipQueue: true });
        report.smsSent = true;
      } catch (error) {
        report.errors.push(`SMS not sent: ${error.message}`);
      }
    }
    if (!report.smsSent && institutionId) {
      const relay = await tryCommsRelayWelcomeSms({ phone, body: smsBody, institutionId });
      if (relay.ok) {
        report.smsSent = true;
        report.smsProvider = "comms_relay";
      } else if (relay.error) {
        report.errors.push(`Safaricom relay SMS: ${relay.error}`);
      }
    }
    if (!report.smsSent && !smsChannelReady() && !institutionId) {
      report.errors.push("SMS channel unavailable (configure Africa's Talking AT_* or institution comms relay).");
    }
  }

  // Always print credential traffic for ops traceability.
  // eslint-disable-next-line no-console
  console.log(`[IMIS NOTICE] ${subject}\n${message}`);
  return report;
}

async function dispatchImisWelcomeNotice({
  email,
  phone,
  fullName,
  institutionName,
  institutionCode,
  username,
  temporaryPassword,
  role,
  mode = "welcome",
  institutionId = null
}) {
  const tpl = buildImisWelcomeEmail({
    fullName: fullName || "User",
    institutionName: institutionName || "Institution",
    institutionCode: institutionCode || "—",
    username: username || "—",
    temporaryPassword: temporaryPassword || "—",
    role: role || "User",
    mode
  });
  return dispatchCredentialNotice({
    email,
    phone,
    subject: tpl.subject,
    message: tpl.text,
    html: tpl.html,
    preheader: tpl.preheader,
    institutionId,
    smsText: buildWelcomeCredentialSmsText({
      fullName,
      institutionCode,
      username,
      temporaryPassword
    })
  });
}

function buildInstitutionRegisteredNotice({ institutionName, institutionCode, email, phone }) {
  const loginUrl = String(process.env.FRONTEND_ORIGIN || process.env.IMIS_LOGIN_URL || "https://www.theimis.com").replace(/\/$/, "");
  const text = [
    "WELCOME TO IMIS SYSTEM FOR BASIC EDUCATION LEARNING INSTITUTIONS.",
    "",
    `Institution: ${institutionName}`,
    `Institution Code: ${institutionCode}`,
    "",
    "Your institution has been registered on THE-IMIS platform.",
    "Next step: your System Developer will register the Principal/HOI account.",
    "Once registered, login credentials will be sent to the official email and phone on file.",
    "",
    `Login portal: ${loginUrl}`,
    "",
    `Support: support@theimis.com`
  ].join("\n");
  const smsText = `IMIS SYSTEM: ${institutionName} registered. Code: ${institutionCode}. HOI login credentials will follow by email/SMS. Login: ${loginUrl}`;
  return { subject: `IMIS Institution Registered — ${institutionCode}`, text, smsText };
}

function evaluatePasswordRotation(user = {}) {
  const role = normalizeRole(user.role);
  if (!PASSWORD_ROTATION_DAYS || PASSWORD_ROTATION_EXEMPT_ROLES.has(role)) {
    return {
      requiredDays: PASSWORD_ROTATION_DAYS,
      exempt: true,
      remainingDays: null,
      overdue: false,
      passwordAgeDays: null,
      referenceDate: null
    };
  }
  const referenceDateRaw = user.password_last_changed_at || user.updated_at || user.created_at || null;
  const referenceDate = referenceDateRaw ? dayjs(referenceDateRaw) : dayjs();
  const ageDays = Math.max(dayjs().diff(referenceDate, "day"), 0);
  const remainingDays = PASSWORD_ROTATION_DAYS - ageDays;
  return {
    requiredDays: PASSWORD_ROTATION_DAYS,
    exempt: false,
    remainingDays,
    overdue: remainingDays < 0,
    passwordAgeDays: ageDays,
    referenceDate: referenceDate.format("YYYY-MM-DD HH:mm:ss")
  };
}

const DEFAULT_MODULE_ACCESS_BY_ROLE = {
  [ROLES.SUPER_SYSTEM_DEVELOPER]: Object.values(MODULE_KEYS),
  [ROLES.SYSTEM_DEVELOPER]: Object.values(MODULE_KEYS),
  [ROLES.SYSTEM_ADMINISTRATOR]: [],
  [ROLES.ADMIN]: [],
  [ROLES.HEAD_OF_INSTITUTION]: [],
  [ROLES.HEAD_OF_INSTITUTION_2]: [],
  [ROLES.DEPUTY_HEAD_OF_INSTITUTION]: [],
  [ROLES.ICT_MANAGER]: [],
  [ROLES.MOD]: [],
  [ROLES.TSC]: [],
  [ROLES.TEACHER]: [],
  [ROLES.SENIOR_TEACHER]: [],
  [ROLES.HEAD_OF_DEPARTMENT]: [],
  [ROLES.NON_TEACHING_STAFF]: [],
  [ROLES.BOM]: [],
  [ROLES.PARENT]: [],
  [ROLES.LEARNER]: [],
  [ROLES.SUPPLIER]: [],
  [ROLES.CONTRACTOR]: []
};

async function hasModuleAccessSingle(user, normalizedRole, moduleKey) {
  if (isModuleAccessForbiddenForInstitutionUser(user, moduleKey)) {
    return false;
  }
  const aliasKeys = [];
  if (
    moduleKey === MODULE_KEYS.CURRICULUM_MANAGEMENT ||
    moduleKey === MODULE_KEYS.CONTENT_MANAGEMENT ||
    moduleKey === MODULE_KEYS.LAWS
  ) {
    aliasKeys.push(
      MODULE_KEYS.LAWS,
      MODULE_KEYS.CURRICULUM_MANAGEMENT,
      MODULE_KEYS.CONTENT_MANAGEMENT,
      "content-management"
    );
  } else if (moduleKey === MODULE_KEYS.ACCESS_CONTROL || moduleKey === MODULE_KEYS.SECURITY_AUDIT) {
    aliasKeys.push(MODULE_KEYS.ACCESS_CONTROL, MODULE_KEYS.SECURITY_AUDIT, "security-login-audit");
  } else {
    aliasKeys.push(moduleKey);
  }
  const uniqueKeys = [...new Set(aliasKeys.filter(Boolean))];
  for (const key of uniqueKeys) {
    // eslint-disable-next-line no-await-in-loop
    const allowed = await hasModuleAccessSingleCore(user, normalizedRole, key);
    if (allowed) return true;
  }
  return false;
}

async function hasModuleAccessSingleCore(user, normalizedRole, moduleKey) {
  if (
    isInstitutionAccessManagementRole(normalizedRole) &&
    user?.institution_id &&
    isInstitutionAccessManagementModuleKey(moduleKey)
  ) {
    return true;
  }
  if (isModuleAccessForbiddenForInstitutionUser(user, moduleKey)) {
    return false;
  }
  if (
    isInstitutionLeadershipRole(normalizedRole) &&
    user?.institution_id &&
    (await institutionHasApprovedModule(user.institution_id, moduleKey))
  ) {
    return true;
  }
  // rev46 (approval gate): non-developer users start with NO access until an
  // approved row exists in module_access_grants. Existing
  // user_module_access_overrides remain authoritative if present.
  const defaultModules = DEFAULT_MODULE_ACCESS_BY_ROLE[normalizedRole] || [];
  const overrides = await query(
    `SELECT can_access
     FROM user_module_access_overrides
     WHERE user_id = ? AND module_key = ?
       AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')
     ORDER BY id DESC
     LIMIT 1`,
    [user.id, moduleKey]
  );
  if (overrides.length) {
    if (Number(overrides[0].can_access) === 1 && isModuleAccessForbiddenForInstitutionUser(user, moduleKey)) {
      return false;
    }
    return Number(overrides[0].can_access) === 1;
  }
  // If approval-gate is enabled (default true), require an explicit grant for
  // institution roles. The Super/System Developer paths above already returned.
  const approvalGateEnabled =
    String(process.env.IIMS_APPROVAL_GATE || "true").toLowerCase() !== "false";
  if (approvalGateEnabled) {
    try {
      const grants = await query(
        `SELECT 1 FROM module_access_grants
         WHERE user_id = ? AND institution_id = ? AND module_key = ?
           AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')
           AND approved = 1
         LIMIT 1`,
        [user.id, user.institution_id, moduleKey]
      );
      if (grants.length) return true;
    } catch (_) {
      // module_access_grants may not yet be migrated on first boot.
    }
    return false;
  }
  return defaultModules.includes(moduleKey);
}

async function hasModuleAccess(user, moduleKey) {
  if (!moduleKey) {
    return true;
  }
  if (!user?.id) {
    return false;
  }
  const normalizedRole = normalizeRole(user.role);
  if (normalizedRole === ROLES.SUPER_SYSTEM_DEVELOPER) {
    return true;
  }
  if (normalizedRole === ROLES.SYSTEM_DEVELOPER) {
    return hasModuleAccessSingle(user, normalizedRole, moduleKey);
  }
  if (isInstitutionLeadershipRole(normalizedRole)) {
    if (SUPER_SYSTEM_DEVELOPER_ONLY_MODULE_KEYS.has(moduleKey)) {
      return false;
    }
    if (isModuleAccessForbiddenForInstitutionUser(user, moduleKey)) {
      return false;
    }
    return hasModuleAccessSingle(user, normalizedRole, moduleKey);
  }
  if (isTeachingStaffRole(normalizedRole) && moduleKey === MODULE_KEYS.DASHBOARD) {
    return true;
  }
  if (SUPER_SYSTEM_DEVELOPER_ONLY_MODULE_KEYS.has(moduleKey)) {
    return false;
  }
  const staffBundleKeys = [
    MODULE_KEYS.STAFF_SERVICE_PROVIDERS,
    MODULE_KEYS.MANAGEMENT_TEACHERS,
    MODULE_KEYS.MANAGEMENT_NON_TEACHING,
    MODULE_KEYS.MANAGEMENT_BOM,
    MODULE_KEYS.MANAGEMENT_PA,
    MODULE_KEYS.MANAGEMENT_SPONSORS,
    MODULE_KEYS.MANAGEMENT_SERVICE_PROVIDERS
  ];
  if (staffBundleKeys.includes(moduleKey)) {
    for (const bundledKey of staffBundleKeys) {
      // eslint-disable-next-line no-await-in-loop
      if (await hasModuleAccessSingle(user, normalizedRole, bundledKey)) {
        return true;
      }
    }
    return false;
  }
  const examStackKeys = [
    MODULE_KEYS.CBC_CURRICULUM_EDITOR,
    MODULE_KEYS.ACADEMIC_EXAMS,
    MODULE_KEYS.ACADEMIC_MARKS
  ];
  if (examStackKeys.includes(moduleKey)) {
    for (const bundledKey of examStackKeys) {
      // eslint-disable-next-line no-await-in-loop
      if (await hasModuleAccessSingle(user, normalizedRole, bundledKey)) {
        return true;
      }
    }
    return false;
  }
  return hasModuleAccessSingle(user, normalizedRole, moduleKey);
}

async function userHasDelegatedAccessControl(user) {
  if (!user?.id) return false;
  const overrides = await query(
    `SELECT can_access
     FROM user_module_access_overrides
     WHERE user_id = ?
       AND module_key = ?
       AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')
     ORDER BY id DESC
     LIMIT 1`,
    [user.id, MODULE_KEYS.ACCESS_CONTROL]
  );
  return overrides.length ? Number(overrides[0].can_access) === 1 : false;
}

function enforceAccessControlActors() {
  return asyncHandler(async (req, res, next) => {
    const role = normalizeRole(req.user.role);
    if (
      isAnySystemDeveloperRole(role) ||
      isPrincipalHoiRole(role) ||
      role === ROLES.SYSTEM_ADMINISTRATOR
    ) {
      return next();
    }
    const delegated = await userHasDelegatedAccessControl(req.user);
    if (!delegated) {
      return res.status(403).json({
        error:
          "Access Control is reserved for System Developer / Principal / HOI (including HOI 2) unless the System Developer has granted you delegated access."
      });
    }
    return next();
  });
}

function enforceModuleAccess(moduleKey) {
  return asyncHandler(async (req, res, next) => {
    if (Number(req.user?.is_suspended) === 1) {
      return res.status(403).json({
        error:
          `You are suspended. Kindly contact the System Developer (${SYSTEM_DEVELOPER_CONTACT_EMAIL}, ${SYSTEM_DEVELOPER_CONTACT_PHONE}).`,
        suspended: true,
        system_developer_contact: {
          email: SYSTEM_DEVELOPER_CONTACT_EMAIL,
          phone: SYSTEM_DEVELOPER_CONTACT_PHONE
        }
      });
    }
    const allowed = await hasModuleAccess(req.user, moduleKey);
    if (!allowed) {
      return res.status(403).json({
        error: buildModuleRightsErrorMessage(moduleKey, req.user)
      });
    }
    return next();
  });
}

function enforceAnyModuleAccess(moduleKeys = []) {
  const keys = Array.isArray(moduleKeys) ? moduleKeys.filter(Boolean) : [];
  return asyncHandler(async (req, res, next) => {
    if (Number(req.user?.is_suspended) === 1) {
      return res.status(403).json({
        error:
          `You are suspended. Kindly contact the System Developer (${SYSTEM_DEVELOPER_CONTACT_EMAIL}, ${SYSTEM_DEVELOPER_CONTACT_PHONE}).`,
        suspended: true,
        system_developer_contact: {
          email: SYSTEM_DEVELOPER_CONTACT_EMAIL,
          phone: SYSTEM_DEVELOPER_CONTACT_PHONE
        }
      });
    }
    if (!keys.length) return next();
    for (const key of keys) {
      // eslint-disable-next-line no-await-in-loop
      if (await hasModuleAccess(req.user, key)) {
        return next();
      }
    }
    return res.status(403).json({
      error: `Access denied. You need rights to one of: ${keys.join(", ")}.`
    });
  });
}

function canManageAcrossInstitutions(user) {
  const role = normalizeRole(user?.role);
  return (
    isSuperSystemDeveloperRole(role) ||
    isAnySystemDeveloperRole(role) ||
    isSuperSystemDeveloperUsername(user?.username) ||
    role === ROLES.MOD ||
    role === ROLES.TSC
  );
}

const NATIONAL_OVERSIGHT_INSTITUTION_CODE = cleanValue(
  process.env.NATIONAL_OVERSIGHT_INSTITUTION_CODE || "000/MOE/001"
);

async function resolveNationalOversightInstitutionId() {
  const fromEnv = Number(process.env.NATIONAL_OVERSIGHT_INSTITUTION_ID || 0);
  if (Number.isFinite(fromEnv) && fromEnv > 0) {
    return fromEnv;
  }
  const existing = await query(
    `SELECT id
     FROM institutions
     WHERE institution_code = ?
     LIMIT 1`,
    [NATIONAL_OVERSIGHT_INSTITUTION_CODE]
  );
  if (existing.length) {
    return Number(existing[0].id);
  }
  const insert = await query(
    `INSERT INTO institutions
      (institution_name, institution_code, email, phone, county, category, sub_county, location, village, postal_address, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      "MoE & TSC National Platform",
      NATIONAL_OVERSIGHT_INSTITUTION_CODE,
      cleanValue(process.env.NATIONAL_OVERSIGHT_EMAIL || "national@theimis.com"),
      cleanValue(process.env.NATIONAL_OVERSIGHT_PHONE || "+254700000000"),
      "Nairobi",
      "National Oversight",
      "National",
      "National",
      "National",
      "P.O Box 30040-00100"
    ]
  );
  return Number(insert.insertId || 0);
}

function resolveTenantInstitutionId(req) {
  const ownId = Number(req.user?.institution_id || 0);
  const overrideId = Number(
    req.body?.institution_id || req.query?.institution_id || req.headers["x-institution-id"] || 0
  );
  if (isAnySystemDeveloperRole(req.user?.role)) {
    const picked = overrideId || ownId;
    return Number.isFinite(picked) && picked > 0 ? picked : 0;
  }
  if (canManageAcrossInstitutions(req.user) && overrideId > 0) {
    return overrideId;
  }
  return Number.isFinite(ownId) && ownId > 0 ? ownId : 0;
}

const SYSTEM_DEVELOPER_PLATFORM_INSTITUTION_CODE = cleanValue(
  process.env.SYSTEM_DEVELOPER_INSTITUTION_CODE || PLATFORM_INSTITUTION_CODES.SSD
);
const SYSTEM_DEVELOPER_PLATFORM_INSTITUTION_NAME = cleanValue(
  process.env.SYSTEM_DEVELOPER_INSTITUTION_NAME || AGREEMENT_COMPANY.name
);

async function resolveOrCreateInstitutionByCode({
  institutionCode,
  institutionName,
  county = "Nairobi",
  category = "Platform",
  subCounty = "National",
  location = "National",
  village = "National",
  postalAddress = "P.O Box 30040-00100",
  email = "",
  phone = ""
} = {}) {
  const code = cleanValue(institutionCode).toUpperCase();
  if (!code) return 0;
  const existing = await query(
    `SELECT id FROM institutions WHERE UPPER(institution_code) = ? LIMIT 1`,
    [code]
  );
  if (existing.length) {
    return Number(existing[0].id || 0);
  }
  const insert = await query(
    `INSERT INTO institutions
      (institution_name, institution_code, email, phone, county, category, sub_county, location, village, postal_address, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      cleanValue(institutionName) || code,
      code,
      cleanValue(email) || cleanValue(process.env.SYSTEM_DEVELOPER_EMAIL || "support@theimis.com"),
      cleanValue(phone) || cleanValue(process.env.SYSTEM_DEVELOPER_PHONE || "+254725757767"),
      county,
      category,
      subCounty,
      location,
      village,
      postalAddress
    ]
  );
  return Number(insert.insertId || 0);
}

async function resolveSystemDeveloperPlatformInstitutionId(role = ROLES.SUPER_SYSTEM_DEVELOPER) {
  const normalizedRole = normalizeRole(role);
  const institutionCode =
    normalizedRole === ROLES.SYSTEM_DEVELOPER
      ? cleanValue(process.env.SD_PLATFORM_INSTITUTION_CODE || PLATFORM_INSTITUTION_CODES.SD)
      : cleanValue(process.env.SYSTEM_DEVELOPER_INSTITUTION_CODE || PLATFORM_INSTITUTION_CODES.SSD);
  const institutionName =
    normalizedRole === ROLES.SYSTEM_DEVELOPER
      ? cleanValue(process.env.SD_PLATFORM_INSTITUTION_NAME || "IMIS System Developer Platform")
      : SYSTEM_DEVELOPER_PLATFORM_INSTITUTION_NAME;
  const fromEnv = Number(process.env.SYSTEM_DEVELOPER_INSTITUTION_ID || 0);
  if (Number.isFinite(fromEnv) && fromEnv > 0 && normalizedRole !== ROLES.SYSTEM_DEVELOPER) {
    return fromEnv;
  }
  return resolveOrCreateInstitutionByCode({
    institutionCode,
    institutionName,
    category: "Platform",
    subCounty: normalizedRole === ROLES.SYSTEM_DEVELOPER ? "SD" : "SSD"
  });
}

function resolveActorInstitutionId(req, options = {}) {
  const ownId = Number(req.user?.institution_id || 0);
  const overrideId = Number(
    req.query?.institution_id || req.body?.institution_id || req.headers["x-institution-id"] || 0
  );
  if (canManageAcrossInstitutions(req.user)) {
    if (overrideId > 0) return overrideId;
    if (options.allowCrossScopeDefault !== false && ownId > 0) return ownId;
    return 0;
  }
  return ownId > 0 ? ownId : 0;
}

async function findModuleConfigRecord(req, config, recordId) {
  const scopedFilter = getScopedFilter(config, req.user);
  const id = Number(recordId || 0);
  if (!id) return { error: { status: 400, error: "Valid record id is required." } };
  if (canManageAcrossInstitutions(req.user)) {
    const rows = await query(
      `SELECT * FROM ${config.table} WHERE id = ?${scopedFilter.where} LIMIT 1`,
      [id, ...scopedFilter.params]
    );
    if (!rows.length) return { error: { status: 404, error: "Record not found." } };
    const scopeError = await assertInstitutionScopeAccess(
      req,
      rows[0].institution_id,
      "You are not allowed to access this institution scope."
    );
    if (scopeError) return { error: scopeError };
    return { row: rows[0], institutionId: Number(rows[0].institution_id || 0) };
  }
  const institutionId = Number(req.user.institution_id || 0);
  const rows = await query(
    `SELECT * FROM ${config.table} WHERE id = ? AND institution_id = ?${scopedFilter.where} LIMIT 1`,
    [id, institutionId, ...scopedFilter.params]
  );
  if (!rows.length) return { error: { status: 404, error: "Record not found." } };
  return { row: rows[0], institutionId };
}

async function getSystemDeveloperAssignedInstitutionIds(userId) {
  const normalizedUserId = Number(userId || 0);
  if (!normalizedUserId) return [];
  const rows = await query(
    `SELECT institution_id
     FROM system_developer_institution_assignments
     WHERE developer_user_id = ?
       AND is_active = 1`,
    [normalizedUserId]
  );
  return rows
    .map((row) => Number(row.institution_id || 0))
    .filter((id) => id > 0);
}

async function hasInstitutionScopeAccess(user, targetInstitutionId, options = {}) {
  const targetId = Number(targetInstitutionId || 0);
  if (!targetId) return false;
  if (canManageAcrossInstitutions(user)) return true;
  const role = normalizeRole(user?.role);
  const ownInstitutionId = Number(user?.institution_id || 0);
  const includeOwnInstitution = options.includeOwnInstitution !== false;
  if (includeOwnInstitution && ownInstitutionId === targetId) {
    return true;
  }
  if (role !== ROLES.SYSTEM_DEVELOPER) {
    return false;
  }
  const assignedInstitutionIds = await getSystemDeveloperAssignedInstitutionIds(user?.id);
  return assignedInstitutionIds.includes(targetId);
}

async function assertInstitutionScopeAccess(req, targetInstitutionId, forbiddenMessage) {
  const allowed = await hasInstitutionScopeAccess(req.user, targetInstitutionId);
  if (!allowed) {
    return {
      error: forbiddenMessage || "You are not allowed to access this institution scope.",
      status: 403
    };
  }
  return null;
}

async function loadInstitutionScopeOptions(user) {
  if (canManageAcrossInstitutions(user)) {
    return query(
      `SELECT id, institution_name, institution_code
       FROM institutions
       ORDER BY institution_name ASC`
    );
  }
  const ownInstitutionId = Number(user?.institution_id || 0);
  if (normalizeRole(user?.role) !== ROLES.SYSTEM_DEVELOPER) {
    return query(
      `SELECT id, institution_name, institution_code
       FROM institutions
       WHERE id = ?
       ORDER BY institution_name ASC`,
      [ownInstitutionId]
    );
  }
  const assignedIds = await getSystemDeveloperAssignedInstitutionIds(user?.id);
  const scopedIds = Array.from(new Set([ownInstitutionId, ...assignedIds])).filter((id) => id > 0);
  if (!scopedIds.length) return [];
  const placeholders = scopedIds.map(() => "?").join(", ");
  return query(
    `SELECT id, institution_name, institution_code
     FROM institutions
     WHERE id IN (${placeholders})
     ORDER BY institution_name ASC`,
    scopedIds
  );
}

function buildModuleRightsErrorMessage(moduleKey, user) {
  const role = normalizeRole(user?.role);
  if (isAnySystemDeveloperRole(role)) return null;
  const label = String(moduleKey || "this module").replace(/-/g, " ");
  if (isInstitutionLeadershipRole(role) || isInstitutionAccessManagementRole(role)) {
    return `You are not allowed to access ${label}. Grant this module under Institution Authentication & Permissions, or contact the Super System Developer.`;
  }
  return `You are not allowed to access ${label}. Contact your Principal/HOI or ICT Manager to request module access.`;
}

function determineRecycleVisibilityScope(user) {
  const role = normalizeRole(user?.role);
  if (isAnySystemDeveloperRole(role)) {
    return { includeAllInstitutions: true, scopeInstitutionId: null };
  }
  return { includeAllInstitutions: false, scopeInstitutionId: Number(user?.institution_id || 0) || null };
}

function canPurgeRecycleItem(requestUser, recycleItem) {
  const actorRole = normalizeRole(requestUser?.role);
  if (isAnySystemDeveloperRole(actorRole)) {
    return { allowed: true, mode: "SYSTEM_DEVELOPER_PURGE" };
  }
  if (Number(recycleItem?.institution_id || 0) !== Number(requestUser?.institution_id || 0)) {
    return { allowed: false, mode: "OUT_OF_SCOPE" };
  }
  return { allowed: true, mode: "INSTITUTION_SOFT_PURGE" };
}

async function loadInstitutionAgreementContext(institutionId) {
  const rows = await query(
    `SELECT i.*, u.username AS admin_username
     FROM institutions i
     LEFT JOIN users u ON u.institution_id = i.id AND u.role IN (?, ?)
     WHERE i.id = ?
     ORDER BY u.id ASC
     LIMIT 1`,
    [ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, institutionId]
  );
  return rows.length ? rows[0] : null;
}

async function assertInstitutionAgreementAccess(req, institutionRow) {
  if (!institutionRow) {
    return { error: "Institution not found.", status: 404 };
  }
  const accessError = await assertInstitutionScopeAccess(
    req,
    institutionRow.id,
    "You are not allowed to access this institution's agreement."
  );
  if (accessError) {
    return accessError;
  }
  return null;
}

async function archiveRecycleBinItem({
  institutionId,
  entityName,
  entityId = null,
  payload = {},
  deletedByUserId = null,
  deletedByRole = null,
  recycleContext = null
}) {
  const parsedPayload = payload && typeof payload === "object" ? { ...payload } : {};
  const existingMeta = parsedPayload.__recycle_meta && typeof parsedPayload.__recycle_meta === "object"
    ? parsedPayload.__recycle_meta
    : {};
  const mergedMeta = {
    ...existingMeta,
    ...(recycleContext && typeof recycleContext === "object" ? recycleContext : {}),
    deleted_by_user_id: Number(deletedByUserId) || null,
    deleted_at: dayjs().format("YYYY-MM-DD HH:mm:ss")
  };
  parsedPayload.__recycle_meta = mergedMeta;
  // rev46 (item 8): when a developer (Super/System) deletes anything, the row is
  // hidden from institution admins and HoIs no matter what. Institutions only see
  // items deleted by themselves or other institution-scoped users.
  const effectiveRole = normalizeRole(
    deletedByRole || mergedMeta?.deleted_by_role || ""
  );
  if (effectiveRole === ROLES.SUPER_SYSTEM_DEVELOPER && !mergedMeta.backfilled) {
    return;
  }
  const isDeveloperDeletion =
    effectiveRole === ROLES.SUPER_SYSTEM_DEVELOPER ||
    effectiveRole === ROLES.SYSTEM_DEVELOPER;
  const peerHiddenRoles = buildPeerHoiHiddenRolesForDeleter(effectiveRole);
  const hiddenRoles = isDeveloperDeletion
    ? JSON.stringify(["ADMIN", "HEAD_OF_INSTITUTION", "HEAD_OF_INSTITUTION_2", "ICT_MANAGER", "DEPUTY_HEAD_OF_INSTITUTION"])
    : peerHiddenRoles.length
      ? JSON.stringify(peerHiddenRoles)
      : null;
  await query(
    `INSERT INTO recycle_bin_items
      (institution_id, entity_name, entity_id, archived_payload_json, deleted_by_user_id, status, hidden_for_roles_json)
     VALUES (?, ?, ?, ?, ?, 'TRASHED', ?)`,
    [
      institutionId,
      cleanValue(entityName),
      Number(entityId) || null,
      JSON.stringify(parsedPayload),
      Number(deletedByUserId) || null,
      hiddenRoles
    ]
  );
}

async function canManageInstitutionUser(reqUser, targetInstitutionId) {
  return hasInstitutionScopeAccess(reqUser, targetInstitutionId);
}

function buildRecycleContextFromRequest(req, extra = {}) {
  const authDetails = buildAuthAuditDetails(req, req?.user?.username || "", {});
  return {
    deleted_by_username: cleanValue(req?.user?.username || null) || null,
    deleted_by_full_name: cleanValue(req?.user?.full_name || null) || null,
    deleted_by_role: normalizeRole(req?.user?.role || ""),
    ip_address: cleanValue(authDetails?.ip_address || null) || null,
    machine_name: cleanValue(authDetails?.machine_name || null) || null,
    deleted_ip_address: cleanValue(authDetails?.ip_address || null) || null,
    deleted_machine_name: cleanValue(authDetails?.machine_name || null) || null,
    user_agent: cleanValue(authDetails?.user_agent || null) || null,
    ...extra
  };
}

function isSafeTableIdentifier(name) {
  return /^[a-z_][a-z0-9_]*$/i.test(cleanValue(name));
}

/** Legacy recycle-bin entity labels → real MySQL table names */
const RECYCLE_ENTITY_TABLE_ALIASES = Object.freeze({
  exam_batch_number: "exam_batch_numbers"
});

function resolveRecycleRestoreTable(entityName) {
  const raw = cleanValue(entityName);
  const key = raw.toLowerCase();
  return RECYCLE_ENTITY_TABLE_ALIASES[key] || raw;
}

const RECYCLE_JSON_COLUMNS = new Set([
  "batch_json",
  "mapping_json",
  "schedule_json",
  "plan_json",
  "grades_json",
  "streams_json",
  "learning_areas_json",
  "papers_json",
  "metadata_json",
  "marks_json",
  "list_json",
  "hidden_for_roles_json"
]);

const cachedTableColumnMeta = new Map();

async function getTableColumnMeta(tableName) {
  if (!isSafeTableIdentifier(tableName)) return new Map();
  const cacheKey = String(tableName || "").trim().toLowerCase();
  if (cachedTableColumnMeta.has(cacheKey)) {
    return cachedTableColumnMeta.get(cacheKey);
  }
  const rows = await query(
    `SELECT COLUMN_NAME, DATA_TYPE, COLUMN_TYPE
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?`,
    [tableName]
  );
  const meta = new Map(
    rows.map((row) => [row.COLUMN_NAME, { dataType: String(row.DATA_TYPE || "").toLowerCase(), columnType: row.COLUMN_TYPE }])
  );
  cachedTableColumnMeta.set(cacheKey, meta);
  return meta;
}

function normalizeRecycleFieldValue(columnName, value, columnMeta) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const dataType = columnMeta?.dataType || "";
  const columnType = String(columnMeta?.columnType || "").toLowerCase();
  if (RECYCLE_JSON_COLUMNS.has(columnName) || dataType === "json" || columnType.startsWith("json")) {
    if (typeof value === "object") return JSON.stringify(value);
    return value;
  }
  if (["datetime", "timestamp", "date", "time"].includes(dataType)) {
    if (value instanceof Date) {
      return dayjs(value).format(dataType === "date" ? "YYYY-MM-DD" : "YYYY-MM-DD HH:mm:ss");
    }
    const raw = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) {
      const parsed = dayjs(raw);
      if (parsed.isValid()) {
        return parsed.format(dataType === "date" ? "YYYY-MM-DD" : "YYYY-MM-DD HH:mm:ss");
      }
    }
  }
  if (typeof value === "boolean" && (dataType === "tinyint" || dataType === "bit")) {
    return value ? 1 : 0;
  }
  return value;
}

async function prepareRecycleInsertPayload(payload, tableName) {
  const source = payload && typeof payload === "object" ? { ...payload } : {};
  delete source.__recycle_meta;
  const columns = await getTableColumns(tableName);
  const columnMeta = await getTableColumnMeta(tableName);
  const insertPayload = {};
  for (const column of columns) {
    if (!Object.prototype.hasOwnProperty.call(source, column)) continue;
    const normalized = normalizeRecycleFieldValue(column, source[column], columnMeta.get(column));
    if (normalized !== undefined) insertPayload[column] = normalized;
  }
  return insertPayload;
}

const cachedTableColumns = new Map();

async function getTableColumns(tableName) {
  if (!isSafeTableIdentifier(tableName)) return [];
  const cacheKey = String(tableName || "").trim().toLowerCase();
  if (cachedTableColumns.has(cacheKey)) {
    return cachedTableColumns.get(cacheKey);
  }
  const rows = await query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?`,
    [tableName]
  );
  const names = rows.map((row) => row.COLUMN_NAME);
  cachedTableColumns.set(cacheKey, names);
  return names;
}

/** Drops payload keys MySQL doesn't have yet (avoids ER_BAD_FIELD errors when schema drift / partial imports). */
async function filterRowByTableColumns(tableName, row) {
  const source = row && typeof row === "object" ? row : {};
  const keys = Object.keys(source);
  if (!keys.length) {
    return {};
  }
  const existing = await getExistingColumns(tableName, keys);
  const allow = new Set(existing);
  const out = {};
  for (const key of keys) {
    if (allow.has(key)) {
      out[key] = source[key];
    }
  }
  return out;
}

function getClassTeacherLearnerFilter(user) {
  const normalizedRole = normalizeRole(user.role);
  if (normalizedRole !== ROLES.CLASS_TEACHER) {
    return { where: "", params: [] };
  }
  const assignment = cleanValue(user.assigned_grade);
  if (!assignment) {
    return { where: " AND 1 = 0", params: [] };
  }
  const stream = cleanValue(user.assigned_stream);
  if (/^form\s/i.test(assignment)) {
    if (stream) {
      return { where: " AND form_name = ? AND stream = ?", params: [assignment, stream] };
    }
    return { where: " AND form_name = ?", params: [assignment] };
  }
  if (stream) {
    return { where: " AND grade = ? AND stream = ?", params: [assignment, stream] };
  }
  return { where: " AND grade = ?", params: [assignment] };
}

function getScopedFilter(config, user) {
  const normalizedRole = normalizeRole(user.role);
  if (config?.table === "learners" && normalizedRole === ROLES.CLASS_TEACHER) {
    return getClassTeacherLearnerFilter(user);
  }
  const resolveScopedIdentity = (columnName) => {
    const normalizedColumn = cleanValue(columnName || "").toLowerCase();
    if (normalizedColumn.endsWith("_user_id") || normalizedColumn === "created_by_user_id") {
      return Number(user.id || 0) || null;
    }
    return cleanValue(user.full_name) || cleanValue(user.username);
  };
  if (
    config?.scopedByRole &&
    Array.isArray(config.scopedByRole.roles) &&
    config.scopedByRole.roles.includes(normalizedRole) &&
    config.scopedByRole.column
  ) {
    const identity = resolveScopedIdentity(config.scopedByRole.column);
    return {
      where: ` AND ${config.scopedByRole.column} = ?`,
      params: [identity]
    };
  }
  return { where: "", params: [] };
}

function buildAgreementLines({ institution, adminUser }) {
  const template = cleanOptionalValue(institution?.agreement_template_text);
  if (template) {
    const today = dayjs().format("YYYY-MM-DD");
    const rendered = template
      .replaceAll("{{DATE}}", today)
      .replaceAll("{{INSTITUTION_NAME}}", institution.institution_name || "-")
      .replaceAll("{{INSTITUTION_CODE}}", institution.institution_code || "-")
      .replaceAll("{{COUNTY}}", institution.county || "-")
      .replaceAll("{{POSTAL_ADDRESS}}", institution.postal_address || "-")
      .replaceAll("{{EMAIL}}", institution.email || "-")
      .replaceAll("{{PHONE}}", institution.phone || "-")
      .replaceAll("{{ADMIN_USERNAME}}", adminUser?.username || "-")
      .replaceAll("{{PROVIDER_NAME}}", AGREEMENT_COMPANY.name)
      .replaceAll("{{PROVIDER_PHONE}}", AGREEMENT_COMPANY.phone)
      .replaceAll("{{PROVIDER_EMAIL}}", AGREEMENT_COMPANY.email);
    return rendered.split("\n");
  }
  const today = dayjs().format("YYYY-MM-DD");
  return [
    `${AGREEMENT_COMPANY.name} - Institution System Agreement`,
    `Date: ${today}`,
    "",
    `To: The Head of Institution`,
    `Institution: ${institution.institution_name}`,
    `Institution Code: ${institution.institution_code}`,
    `County: ${institution.county || "-"}`,
    `Email: ${institution.email || "-"}`,
    `Phone: ${institution.phone || "-"}`,
    "",
    "This agreement confirms that the institution will:",
    "1. Use IMIS in line with all applicable laws and regulations.",
    "2. Protect user credentials and sensitive learner/staff data.",
    "3. Settle subscription/service obligations on time.",
    "4. Prevent misuse under computer misuse and cybercrime statutes.",
    "",
    `Administrator/Head Account: ${adminUser?.username || "-"}`,
    "By using this system, the institution accepts these terms as binding.",
    "",
    `Provider: ${AGREEMENT_COMPANY.name}`,
    `Contacts: ${AGREEMENT_COMPANY.phone} | ${AGREEMENT_COMPANY.email}`
  ];
}


function pickFields(payload, allowedFields) {
  return allowedFields.reduce((acc, field) => {
    if (Object.prototype.hasOwnProperty.call(payload, field)) {
      acc[field] = payload[field];
    }
    return acc;
  }, {});
}

function parseStoredJson(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  if (typeof value === "object") {
    return value;
  }
  const raw = Buffer.isBuffer(value) ? value.toString("utf8") : String(value);
  const normalized = raw.trim();
  if (!normalized || normalized === "[object Object]") {
    return null;
  }
  // Guard malformed legacy payload rows that are not JSON strings.
  if (!normalized.startsWith("{") && !normalized.startsWith("[")) {
    return null;
  }
  try {
    return JSON.parse(normalized);
  } catch (error) {
    return null;
  }
}

const INSTITUTION_USER_SERIAL_EXEMPT_ROLES = new Set([
  ROLES.SUPER_SYSTEM_DEVELOPER,
  ROLES.SYSTEM_DEVELOPER,
  ROLES.MOD,
  ROLES.TSC
]);

function formatInstitutionUserSerial(value = 0) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return "";
  return String(parsed).padStart(3, "0");
}

function shouldAssignInstitutionUserSerial(role = "") {
  return !INSTITUTION_USER_SERIAL_EXEMPT_ROLES.has(normalizeRole(role));
}

async function nextInstitutionUserSerial(institutionId = 0) {
  const scopedId = parseBoundedInt(institutionId, { fallback: 0, min: 1, max: 999999999 });
  if (!scopedId) return 1;
  const rows = await query(
    `SELECT COALESCE(MAX(institution_user_serial), 0) AS max_serial
     FROM users
     WHERE institution_id = ?`,
    [scopedId]
  );
  return Number(rows[0]?.max_serial || 0) + 1;
}

function normalizeRegistryPersonName(value = "") {
  return cleanValue(value)
    .toUpperCase()
    .replace(/^(MRS?|MD|MISS|TR|DR|PROF)\.?\s+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function registryNameTokenMatches(left = "", right = "") {
  const a = String(left || "")
    .replace(/\./g, "")
    .trim()
    .toUpperCase();
  const b = String(right || "")
    .replace(/\./g, "")
    .trim()
    .toUpperCase();
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length === 1 && b.startsWith(a)) return true;
  if (b.length === 1 && a.startsWith(b)) return true;
  if (a.length >= 4 && b.length >= 4) {
    if (a.startsWith(b.slice(0, 3)) || b.startsWith(a.slice(0, 3))) {
      let diff = Math.abs(a.length - b.length);
      const maxLen = Math.max(a.length, b.length);
      for (let index = 0; index < maxLen; index += 1) {
        if (a[index] !== b[index]) diff += 1;
      }
      if (diff <= 2) return true;
    }
  }
  return false;
}

function registryPersonNameMatches(candidateName = "", targetName = "") {
  const candidate = normalizeRegistryPersonName(candidateName);
  const target = normalizeRegistryPersonName(targetName);
  if (!candidate || !target) return false;
  if (candidate === target) return true;
  if (candidate.includes(target) || target.includes(candidate)) return true;
  const candidateTokens = candidate.split(" ").filter(Boolean);
  const targetTokens = target.split(" ").filter(Boolean);
  if (!candidateTokens.length || !targetTokens.length) return false;
  const candidateLast = candidateTokens[candidateTokens.length - 1];
  const targetLast = targetTokens[targetTokens.length - 1];
  if (candidateLast.length >= 2 && targetLast.length >= 2 && candidateLast === targetLast) {
    return candidateTokens[0] === targetTokens[0] || candidateTokens[0].startsWith(targetTokens[0].slice(0, 1));
  }
  const matchedTokens = candidateTokens.filter((token) =>
    targetTokens.some((other) => registryNameTokenMatches(token, other))
  );
  if (matchedTokens.length >= 2) return true;
  const surnameTokens = candidateTokens.filter((token) => token.length > 1);
  const initialTokens = candidateTokens.filter((token) => token.length === 1);
  if (surnameTokens.length && initialTokens.length) {
    return surnameTokens.some((surname) =>
      targetTokens.some(
        (other) =>
          registryNameTokenMatches(surname, other) &&
          initialTokens.some((initial) => targetTokens.some((namePart) => namePart.startsWith(initial)))
      )
    );
  }
  return false;
}

const JOEL_OMINO_TEACHER_REGISTRY_ORDER = [
  "MRS. VERONICA OTIENO",
  "MRS. VINCENCIA ORIGA",
  "MISS BILHA OPONDO",
  "MR. OKELO F",
  "MR. OLILA SETH",
  "MR. BARACK GAVO",
  "MR. AWUONDA WILLIAM",
  "MR. BONYO S",
  "MISS RACHEL ANJEJO",
  "MD. CONCEPTA A.",
  "MD. ABIGAEL OKELO",
  "MD. CAROLYNE MORAA",
  "MR. METRY JUMA",
  "MD. MILLICENT A.",
  "MD. GRACE AJODE",
  "MD. WINNIE ODIPO",
  "MD. BELLAH ODUOR",
  "MD. CAROLYNE OYULA",
  "MD. CHRISTINE ODWA",
  "MR. CALVIN OBOGNO",
  "MR. BENSON AMWAYI",
  "MD. JACKLINE ADHIAMBO",
  "MD. MAURINE ATIENO",
  "MD. MARGRETTE OGUTU",
  "MR. RODGERS OKUNGU",
  "MD. VERA AUMA",
  "MD. BERYL A.",
  "MR. STEVE O",
  "MR. TYRUS OMONDI",
  "MD. MAURINE ACHIENG",
  "MD. SHARON A",
  "MR. KEVIN OBUNDE",
  "MD. VAILLARY A.",
  "MD. PHEOBE",
  "MD. TRACY",
  "TR. KEVIN OM",
  "MR. EDWIN O."
];

async function ensureInstitutionUserSerialAssignments() {
  const serialColumnRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'institution_user_serial'`
  );
  if (!Number(serialColumnRows[0]?.total || 0)) return;

  const joelRows = await query(
    `SELECT id
     FROM institutions
     WHERE LOWER(institution_name) LIKE '%joel omino%'
     ORDER BY id ASC
     LIMIT 1`
  );
  const joelInstitutionId = Number(joelRows[0]?.id || 0);
  if (joelInstitutionId) {
    const joelUsers = await query(
      `SELECT id, full_name, institution_user_serial, created_at
       FROM users
       WHERE institution_id = ?
         AND role NOT IN (?, ?, ?, ?)
       ORDER BY created_at ASC, id ASC`,
      [
        joelInstitutionId,
        ROLES.SUPER_SYSTEM_DEVELOPER,
        ROLES.SYSTEM_DEVELOPER,
        ROLES.MOD,
        ROLES.TSC
      ]
    );
    const assignedIds = new Set();
    for (let index = 0; index < JOEL_OMINO_TEACHER_REGISTRY_ORDER.length; index += 1) {
      const seedName = JOEL_OMINO_TEACHER_REGISTRY_ORDER[index];
      const match = joelUsers.find(
        (row) => !assignedIds.has(Number(row.id)) && registryPersonNameMatches(row.full_name, seedName)
      );
      if (!match) continue;
      assignedIds.add(Number(match.id));
      await query(
        `UPDATE users
         SET institution_user_serial = ?
         WHERE id = ? AND institution_id = ?`,
        [index + 1, match.id, joelInstitutionId]
      );
    }
  }

  const institutions = await query(`SELECT id FROM institutions ORDER BY id ASC`);
  for (const institution of institutions) {
    const institutionId = Number(institution.id || 0);
    if (!institutionId) continue;
    const users = await query(
      `SELECT id, institution_user_serial, created_at
       FROM users
       WHERE institution_id = ?
         AND role NOT IN (?, ?, ?, ?)
       ORDER BY COALESCE(institution_user_serial, 999999) ASC, created_at ASC, id ASC`,
      [institutionId, ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.MOD, ROLES.TSC]
    );
    let nextSerial =
      users.reduce((max, row) => Math.max(max, Number(row.institution_user_serial || 0)), 0) + 1;
    for (const user of users) {
      if (Number(user.institution_user_serial || 0) > 0) continue;
      await query(
        `UPDATE users
         SET institution_user_serial = ?
         WHERE id = ? AND institution_id = ?`,
        [nextSerial, user.id, institutionId]
      );
      nextSerial += 1;
    }
  }
}

async function ensureJoelOminoLearnerLinAssignments() {
  const joelRows = await query(
    `SELECT id, institution_code
     FROM institutions
     WHERE UPPER(institution_code) = ?
        OR LOWER(institution_name) LIKE '%joel omino%'
     ORDER BY id ASC
     LIMIT 1`,
    ["042/CS/001"]
  );
  const institutionId = Number(joelRows[0]?.id || 0);
  if (!institutionId) return;

  const learners = await query(
    `SELECT id, grade, form_name, stream, admission_number, learner_serial_number
     FROM learners
     WHERE institution_id = ?
     ORDER BY
       CAST(REGEXP_SUBSTR(COALESCE(grade, form_name, ''), '[0-9]+') AS UNSIGNED) DESC,
       CASE WHEN LOWER(COALESCE(stream, '')) = 'blue' THEN 0 ELSE 1 END,
       stream ASC,
       id ASC`,
    [institutionId]
  );
  if (!learners.length) return;

  const pending = learners.filter(
    (row) => !/^LIN-\d+$/i.test(cleanValue(row.admission_number || ""))
  );
  if (!pending.length) return;

  const usedNumbers = new Set(
    learners
      .map((row) => cleanValue(row.admission_number || "").toUpperCase())
      .filter((value) => /^LIN-\d+$/.test(value))
  );
  let nextSequence = learners.reduce((max, row) => {
    const match = /^LIN-(\d+)$/i.exec(cleanValue(row.admission_number || ""));
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);

  for (const learner of pending) {
    let admissionNumber = "";
    do {
      nextSequence += 1;
      admissionNumber = `LIN-${String(nextSequence).padStart(3, "0")}`;
    } while (usedNumbers.has(admissionNumber.toUpperCase()));

    usedNumbers.add(admissionNumber.toUpperCase());
    // eslint-disable-next-line no-await-in-loop
    await query(
      `UPDATE learners
       SET admission_number = ?,
           learner_serial_number = COALESCE(learner_serial_number, ?)
       WHERE id = ? AND institution_id = ?
         AND (admission_number IS NULL OR admission_number NOT REGEXP ?)`,
      [admissionNumber, nextSequence, learner.id, institutionId, "^LIN-[0-9]+$"]
    );
  }
}

function safeParseJson(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  try { return JSON.parse(value); } catch { return null; }
}

async function buildInstitutionScopedPortalMeta(institutionId = 0) {
  const scopedId = parseBoundedInt(institutionId, { fallback: 0, min: 0, max: 999999999 });
  if (!scopedId) return {};
  const rows = await query(
    `SELECT institution_level, category, institution_name, institution_code
     FROM institutions
     WHERE id = ?
     LIMIT 1`,
    [scopedId]
  );
  if (!rows.length) return {};
  const inst = rows[0];
  let levelCode = normalizeInstitutionLevelCode(inst.institution_level, inst.category);
  if (!levelCode && inst.institution_code) {
    const codeParts = String(inst.institution_code || "").split("/");
    if (codeParts[1]) {
      levelCode = normalizeInstitutionLevelCode(codeParts[1], inst.category);
    }
  }
  const gradeOptions = getGradesForInstitutionLevelCode(levelCode) || [];
  const formOptions = getFormsForInstitutionLevelCode(levelCode) || [];
  return {
    institution_level: levelCode || inst.institution_level || "",
    institution_category: inst.category || "",
    scoped_grade_options: gradeOptions.length ? gradeOptions : null,
    scoped_form_options: formOptions.length ? formOptions : null,
    scoped_learning_area_options: getLearningAreasForInstitutionLevelCode(levelCode) || []
  };
}

async function getPaginatedRows({
  table,
  institutionId,
  scopeAllInstitutions = false,
  searchFields,
  q,
  extraWhere = "",
  extraParams = [],
  gradeFilter = "",
  streamFilter = "",
  limit = 50,
  offset = 0
}) {
  const normalizePaginationValue = (value, { fallback, min = 0, max = 5000, unlimited = false }) => {
    const parsed = Number.parseInt(String(value ?? ""), 10);
    const cap = unlimited ? getUnlimitedListMax() : max;
    if (!Number.isFinite(parsed)) return fallback;
    if (parsed < min) return min;
    if (parsed > cap) return cap;
    return parsed;
  };
  const unlimitedPeople = isPeopleRegistryTable(table);
  const scopedInstitutionId = parseBoundedInt(institutionId, { fallback: 0, min: 0, max: 999999999 });
  if (!scopeAllInstitutions && !scopedInstitutionId) return [];
  const safeLimit = normalizePaginationValue(limit, {
    fallback: unlimitedPeople ? getUnlimitedListMax() : 50,
    min: 1,
    max: unlimitedPeople ? getUnlimitedListMax() : 5000,
    unlimited: unlimitedPeople
  });
  const safeOffset = normalizePaginationValue(offset, { fallback: 0, min: 0, max: 1000000 });
  const usableFields = Array.isArray(searchFields)
    ? await getExistingColumnsForPagination(table, searchFields)
    : [];
  const search = buildSearchWhere({
    fields: usableFields,
    queryValue: q,
    params: [
      ...(scopeAllInstitutions ? [] : [scopedInstitutionId]),
      ...(Array.isArray(extraParams) ? extraParams : [])
    ]
  });
  let gradeStreamWhere = "";
  const gradeStreamParams = [];
  if (table === "learners") {
    const { buildGradeColumnWhere, buildStreamColumnWhere } = require("../utils/gradeLabels");
    const gradeQ = cleanValue(gradeFilter);
    const streamQ = cleanValue(streamFilter);
    if (gradeQ && !/^all$/i.test(gradeQ)) {
      const gradeWhere = buildGradeColumnWhere("", gradeQ);
      gradeStreamWhere += gradeWhere.sql;
      gradeStreamParams.push(...gradeWhere.params);
    }
    if (streamQ && !/^all$/i.test(streamQ)) {
      const streamWhere = buildStreamColumnWhere("", streamQ);
      gradeStreamWhere += streamWhere.sql;
      gradeStreamParams.push(...streamWhere.params);
    }
  }
  const institutionWhere = scopeAllInstitutions ? "1=1" : "institution_id = ?";
  const orderBy = table === "learners" ? "grade, stream, full_name" : "id DESC";
  const sql = `SELECT * FROM ${table}
               WHERE ${institutionWhere} ${extraWhere}${gradeStreamWhere}${search.where}
               ORDER BY ${orderBy}
               LIMIT ${safeLimit} OFFSET ${safeOffset}`;
  return query(sql, [...search.params, ...gradeStreamParams]);
}

async function getExistingColumns(tableName, candidateColumns = []) {
  const tableColumns = await getTableColumns(tableName);
  const available = new Set(tableColumns);
  return candidateColumns.filter((column) => available.has(column));
}

async function getExistingColumnsForPagination(tableName, candidateColumns = []) {
  return getExistingColumns(tableName, candidateColumns);
}


module.exports = {
  ACCOUNT_MUTATION_COOLDOWN_SECONDS,
  ACCOUNT_MUTATION_TRACKER,
  ADMISSION_REGISTER_HEADERS,
  ADMISSION_STATUS,
  AGREEMENT_COMPANY,
  CBC_LEVELS,
  COUNTIES,
  COUNTY_BY_CODE,
  DEFAULT_MODULE_ACCESS_BY_ROLE,
  DEV_FALLBACK_JWT_SECRET,
  DISABILITY_TYPE_OPTIONS,
  DOCUMENT_CATEGORIES,
  EXAM_TYPES,
  EXPORT_FORMATS,
  FORMS,
  GENDER_OPTIONS,
  GRADES,
  HERO_IMAGE_ALLOWED_MIME_TYPES,
  HERO_IMAGE_EXTENSION_BY_MIME,
  HERO_IMAGE_MAX_BYTES,
  HIGH_PRIVILEGE_REGISTRATION_ROLES,
  IIMS_BUILD_STAMP,
  INSTITUTION_CATEGORIES,
  INSTITUTION_CATEGORY_BY_LABEL,
  INSTITUTION_MODULE_CACHE_TTL_MS,
  INSTITUTION_USER_SERIAL_EXEMPT_ROLES,
  JOEL_OMINO_TEACHER_REGISTRY_ORDER,
  JWT_SECRET,
  KENYA_POSTAL_CODES,
  KICD_LEVEL_PAGES,
  LEAVE_TYPES,
  LOGIN_JITTER_MAX_MS,
  LOGIN_LOCKOUT_MINUTES,
  LOGIN_MAX_ATTEMPTS,
  MAX_PUBLIC_BODY_KEYS,
  MODULE_KEYS,
  NATIONAL_OVERSIGHT_INSTITUTION_CODE,
  ORPHAN_STATUS,
  OTP_MAX_VERIFY_ATTEMPTS,
  OTP_REQUEST_TRACKER,
  OTP_RESEND_COOLDOWN_SECONDS,
  PASSWORD_MIN_LENGTH,
  PASSWORD_ROTATION_DAYS,
  PASSWORD_ROTATION_EXEMPT_ROLES,
  PEOPLE_DELETE_ENTITY_TABLES,
  PERMISSIONS,
  PUBLIC_DASHBOARD_FINGERPRINT,
  PUBLIC_INDEX_FINGERPRINT,
  PUBLIC_ROLE_OPTIONS,
  RECYCLE_BIN_RETENTION_YEARS,
  RECYCLE_ENTITY_TABLE_ALIASES,
  RECYCLE_JSON_COLUMNS,
  RELATIONSHIP_OPTIONS,
  RELIGION_OPTIONS,
  REQUEST_RATE_TRACKER,
  REQUEST_RATE_WINDOW_MS,
  ROLES,
  ROLE_PERMISSIONS,
  SESSION_MAX_HOURS,
  SESSION_MAX_MS,
  STAFF_CATEGORY,
  SUBJECTS,
  SUPER_SYSTEM_DEVELOPER_MAX_ACCOUNTS,
  SUPER_SYSTEM_DEVELOPER_ONLY_MODULE_KEYS,
  SUPER_SYSTEM_DEVELOPER_USERNAMES,
  SYSTEM_DEVELOPER_MAX_ACCOUNTS,
  TERMS,
  TERMS_OF_SERVICE,
  USERNAME_MIN_LENGTH,
  WORLD_COUNTRY_OPTIONS,
  YEAR_JOINED_OPTIONS,
  YEAR_JOINED_WIDE_OPTIONS,
  accountMutationCooldown,
  accountMutationRateLimit,
  admissionRegisterGradeSortRank,
  admissionRegisterScopedFileBase,
  applyRegisterLetterheadContactDefaults,
  archiveRecycleBinItem,
  assertInstitutionAgreementAccess,
  assertInstitutionScopeAccess,
  assignLearnerSchoolIdentityIfMissing,
  assignLearnerSystemId,
  asyncHandler,
  attachDashboardLiveRoutes,
  auditLog,
  augmentAuthAuditDetailsWithInstitution,
  auth,
  authLoginRateLimit,
  loginIpLimiter,
  buildAdmissionRegisterExportFilter,
  buildAdmissionRegisterGroupedSections,
  buildAdmissionRegisterScopedDocumentTitle,
  buildAgreementLines,
  buildAuthAuditDetails,
  buildAuthTokenPayload,
  buildBulkCbcEntries,
  buildCbcSuggestion,
  buildImisWelcomeEmail,
  buildInstitutionDashboardExtras,
  buildInstitutionLetterheadBootstrap,
  buildInstitutionRegisteredNotice,
  buildInstitutionScopedPortalMeta,
  buildInstitutionSummaryStats,
  buildInstitutionUsernameConflictError,
  buildLetterheadBootstrapMeta,
  buildLinSerialSeed,
  buildMarksEntryAuthorizationEmail,
  buildModuleRightsErrorMessage,
  buildOtpDeliveryUnavailableMessage,
  buildOtpExpiry,
  buildRecycleContextFromRequest,
  buildRecycleDeleteDetails,
  buildSearchWhere,
  buildSuggestionFromMappings,
  buildWelcomeCredentialSmsText,
  cacheMiddleware,
  cachedTableColumnMeta,
  cachedTableColumns,
  canActorDeleteAnyRecords,
  canActorDeletePeopleRecords,
  canManageAcrossInstitutions,
  canManageInstitutionUser,
  canPurgeRecycleItem,
  canRegisterInstitution,
  canRegisterInstitutionUsers,
  canRegisterPrivilegedUsers,
  checkHeadOfInstitutionInstitutionCapacity,
  checkOtpRequestCooldown,
  checkSystemDeveloperAccountCapacity,
  cleanOptionalValue,
  cleanValue,
  cleanupOldInstitutionHeroImage,
  clientLoginOtpPayload,
  compression,
  configuredJwtSecret,
  cookieParser,
  cors,
  crypto,
  dayjs,
  delayWithRandomJitter,
  deleteLearnerDependentRows,
  deleteUserDependentRows,
  describeLoginFailureDetail,
  determineRecycleVisibilityScope,
  dispatchCredentialNotice,
  dispatchImisWelcomeNotice,
  emailChannelReady,
  enforceAccessControlActors,
  enforceAccountMutationCooldown,
  enforceAnyModuleAccess,
  enforceModuleAccess,
  enforcePermission,
  enforcePublicSecurity,
  enforceRateLimit,
  enforceRole,
  ensureInstitutionUserSerialAssignments,
  ensureJoelOminoLearnerLinAssignments,
  evaluatePasswordRotation,
  evaluatePasswordStrength,
  express,
  extractKicdCurriculumFromCatalog,
  extractLinGradePart,
  extractTownFromPostalAddress,
  fetchActivityLogsByIds,
  fetchKicdCatalog,
  fetchRecentActivityLogIds,
  filterInstitutionModuleKey,
  filterRowByTableColumns,
  findInstitutionUsernameOwner,
  findModuleConfigRecord,
  formatAdmissionRegisterGroupLabel,
  formatInstitutionPoBox,
  formatInstitutionUserSerial,
  formatLearnerRegisterExportRows,
  formatLearnerSchoolIdentity,
  formatLearnerSerial,
  formatPrintTimestamp,
  formatRoleLabel,
  frontendOrigin,
  fs,
  generateExamStemsWithOpenAi,
  generateOtpCode,
  generateStrongPassword,
  getActiveUserSecurityState,
  getAllCbcLearningAreas,
  getAllPortalRoleValues,
  getAssignableRolesForActor,
  getCacheStats,
  getClassTeacherLearnerFilter,
  getClientIp,
  getClientMachineName,
  getClientPolicySnapshot,
  getFormsForInstitutionLevelCode,
  getGradesForInstitutionLevelCode,
  getHoiAdminSlotStatus,
  getInstitutionAdminAssignableRolesForActor,
  getInstitutionAdminRegistrationRoleValues,
  getInstitutionProfile,
  getInstitutionUserRegistrationRoleOptions,
  getInstitutionUserRegistrationRoleValues,
  getJuniorSecondaryCoreSeedRows,
  getLearningAreasForInstitutionLevelCode,
  getPortalRoleLabelsMap,
  getPostalDetails,
  getPaginatedRows,
  getScopedFilter,
  getSystemDeveloperAssignedInstitutionIds,
  getTableColumnMeta,
  getTableColumns,
  getExistingColumns,
  getUnlimitedListMax,
  hasAllowedPhonePrefix,
  hasInstitutionScopeAccess,
  hasModuleAccess,
  hasModuleAccessSingle,
  hasModuleAccessSingleCore,
  hasPermission,
  hashPassword,
  helmet,
  heroImageUpload,
  heroImageUploadMiddleware,
  importLocalCurriculumFromPdfDirectory,
  institutionHasApprovedModule,
  institutionModuleKeyCache,
  interpretOtpSendResults,
  invalidateInstitutionModuleKeyCache,
  isAccountLocked,
  isAnySystemDeveloperRole,
  isDeputyHoiRole,
  isExaminationLeadershipRole,
  isExaminationStackModuleKey,
  isInstitutionAccessManagementModuleKey,
  isInstitutionAccessManagementRole,
  isInstitutionForbiddenModuleKey,
  isInstitutionForbiddenRightsKey,
  isInstitutionLeadershipRole,
  isInstitutionScopedActor,
  isInstitutionSecurityModuleKey,
  isJoelOminoInstitutionRecord,
  isLoginOtpRequired,
  isModuleAccessForbiddenForInstitutionUser,
  isOtpChannelConfigured,
  isOtpExemptRole,
  isPeopleRegistryTable,
  isPortalIdentifierLoginRole,
  isPrimarySuperSystemDeveloperUser,
  isPrincipalHoiRole,
  isProductionOtpEnv,
  isProtectedInstitutionLeaderRole,
  isRegisteredSuperSystemDeveloperUser,
  isSafeTableIdentifier,
  isSessionExpired,
  isSuperSystemDeveloperRole,
  isSuperSystemDeveloperUsername,
  isTeachingStaffRole,
  isWanyamaInstitutionRecord,
  issueToken,
  jwt,
  listInstitutionApprovedModuleKeys,
  loadInstitutionAgreementContext,
  loadInstitutionRegisterHeaderMeta,
  loadInstitutionScopeOptions,
  logOtpToDevConsole,
  logger,
  loginRequiresInstitutionCode,
  makeNotes,
  mapLearnerRegisterRow,
  moduleAccessAliasKeys,
  multer,
  newUserMustChangePassword,
  nextAdmissionNumber,
  nextInstitutionCode,
  nextInstitutionUserSerial,
  nextLearnerSerialForInstitution,
  nextLinAdmissionSequence,
  nodemailer,
  normalizeAdmissionSeed,
  normalizeDateTime,
  normalizeInstitutionLevelCode,
  normalizeLegacyRecycleBinVisibility,
  normalizePhoneInput,
  normalizeRecycleFieldValue,
  normalizeRegistryPersonName,
  normalizeRole,
  normalizeUploadPath,
  notifyDashboardChange,
  optionalUpper,
  os,
  otpAuthService,
  otpDeliveryConfigured,
  otpVerifyRateLimit,
  padThree,
  parseArchivedRecycleMeta,
  parseBoundedInt,
  parseHiddenRoles,
  parseStoredJson,
  parseTruthy,
  path,
  pickFields,
  portalRoleMatchesLoginSelection,
  prepareRecycleInsertPayload,
  previewLearnerPersonalNumber,
  publicAdmissionLookupRateLimit,
  publicReadRateLimit,
  publicWriteRateLimit,
  purgeExpiredRecycleBinItems,
  query,
  rateLimit,
  readPublicDashboardFingerprint,
  readPublicIndexFingerprint,
  recordFailedLoginAttempt,
  recordOtpFailure,
  recordOtpSuccess,
  registerPlatformTenantGate,
  registerSecurityStateGate,
  registryNameTokenMatches,
  registryPersonNameMatches,
  requireStrongPassword,
  resetLoginFailureState,
  resolveActorInstitutionId,
  resolveAdmissionRegisterDocumentTitle,
  resolveCounty,
  resolveGenericHeroAsset,
  resolveHeroAssetByUploadPath,
  resolveHeroImageAsset,
  resolveInstitutionByCode,
  resolveInstitutionCategory,
  resolveNationalOversightInstitutionId,
  resolveOrCreateInstitutionByCode,
  resolveSystemDeveloperPlatformInstitutionId,
  resolveRecycleRestoreTable,
  resolveRegisterPrincipalHoiName,
  resolveSessionStartedAt,
  resolveTenantInstitutionId,
  roleHiddenFromItem,
  saveBulkModuleAccessOverrides,
  sendAdmissionRegisterExcel,
  sendAdmissionRegisterPdf,
  sendInstitutionBioDataPdf,
  sendOtp,
  sendSimpleExcel,
  sendSimplePdf,
  sendTransactionalEmail,
  sendTransactionalSms,
  shouldAssignInstitutionUserSerial,
  shouldExposeOtpToLoginClient,
  shouldRecycleBinEntryExposeDeleterViewer,
  skipRateLimit,
  smsChannelReady,
  sortLearnerRegisterRows,
  streamInitialLetter,
  syncFromUserRegistry,
  syncFromBioProfile,
  syncAllProfilesFromUserRegistry,
  enrichTeacherRowsFromRegistry,
  ensureBioProfileForUser,
  isTpVlTeacherProfile,
  toPortal,
  tryCommsRelayWelcomeSms,
  twilio,
  upload,
  uploadsPath,
  userExistsWithUsername,
  userHasActiveEntryAuth,
  userHasDelegatedAccessControl,
  uuidv4,
  validatePortalLoginIdentity,
  normalizeUsername,
  validateUsername,
  verifyPassword,
  verifyThreeStepDeleteConfirm,
};
