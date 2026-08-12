"use strict";

const {
  JWT_SECRET,
  ROLES,
  asyncHandler,
  auditLog,
  auth,
  cleanValue,
  crypto,
  dayjs,
  emailChannelReady,
  enforceRateLimit,
  enforceRole,
  fs,
  getClientIp,
  hashPassword,
  invalidateInstitutionModuleKeyCache,
  isAnySystemDeveloperRole,
  jwt,
  multer,
  normalizeRole,
  path,
  query,
  sendTransactionalEmail,
  sendTransactionalSms,
  smsChannelReady,
  upload,
  uploadsPath,
  verifyPassword
} = require("./shared");

const { requireUploadToken, markUploadTokenUsed } = require("../services/uploadTokenService");
const { validateUploadedFiles } = require("../middleware/validateUploadedFiles");
const { ADMISSION_DOC_MIME, TEMPLATE_UPLOAD_MIME } = require("../services/uploadValidationService");
const { registerUploadRecord } = require("../services/uploadRegistryService");

function registerLegacyRoutesPostCsrf(app) {
  // =====================================================================
  // rev56: Curriculum coverage diagnostic (helps trace empty-strand reports)
  // =====================================================================
  app.get(
    "/api/cbc/coverage-diagnostic",
    auth,
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.TEACHER,
      ROLES.SENIOR_TEACHER,
      ROLES.HEAD_OF_DEPARTMENT
    ]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const role = normalizeRole(req.user.role);
      const isDev = role === ROLES.SUPER_SYSTEM_DEVELOPER || role === ROLES.SYSTEM_DEVELOPER;
      const learningArea = cleanValue(req.query?.learning_area || "");
      const grade = cleanValue(req.query?.grade || "");
      const params = [];
      let where = "1=1";
      if (!isDev) { where += " AND institution_id = ?"; params.push(institutionId); }
      if (learningArea) {
        where += " AND LOWER(REPLACE(REPLACE(learning_area, '-', ' '), '  ', ' ')) = LOWER(REPLACE(REPLACE(?, '-', ' '), '  ', ' '))";
        params.push(learningArea);
      }
      if (grade) { where += " AND (grade = ? OR form_name = ?)"; params.push(grade, grade); }

      const curriculum = await query(
        `SELECT
           learning_area, grade, form_name,
           COUNT(*) AS rows_count,
           COUNT(DISTINCT strand) AS distinct_strands,
           COUNT(DISTINCT sub_strand) AS distinct_sub_strands
         FROM cbc_curriculum_entries
         WHERE ${where}
         GROUP BY learning_area, grade, form_name
         ORDER BY learning_area, grade, form_name
         LIMIT 200`,
        params
      );
      const mappings = await query(
        `SELECT
           learning_area, grade, form_name,
           COUNT(*) AS rows_count,
           COUNT(DISTINCT strand) AS distinct_strands
         FROM cbc_structure_mappings
         WHERE ${where}
         GROUP BY learning_area, grade, form_name
         ORDER BY learning_area, grade, form_name
         LIMIT 200`,
        params
      );
      const distinctLearningAreas = await query(
        `SELECT DISTINCT learning_area FROM cbc_curriculum_entries
         ${isDev ? "" : "WHERE institution_id = ?"}
         ORDER BY learning_area
         LIMIT 200`,
        isDev ? [] : [institutionId]
      );
      res.json({
        requested: { learning_area: learningArea, grade },
        curriculum_rollup: curriculum,
        mappings_rollup: mappings,
        distinct_learning_areas: distinctLearningAreas.map((r) => r.learning_area)
      });
    })
  );

  // =====================================================================
  // rev55: Exam blueprint composer (items 15, 16, 17, 20, 21)
  // =====================================================================
  const { composeBalancedExam } = require("../services/examBlueprintService");

  app.post(
    "/api/exam/blueprint/compose",
    auth,
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.TEACHER,
      ROLES.SENIOR_TEACHER,
      ROLES.HEAD_OF_DEPARTMENT
    ]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const body = req.body || {};
      const scope = body.scope || {};
      const requirements = body.requirements || {};
      const role = normalizeRole(req.user.role);
      const isDev = role === ROLES.SUPER_SYSTEM_DEVELOPER || role === ROLES.SYSTEM_DEVELOPER;

      // Pull candidate questions: institution-scoped + approved bank, plus any
      // SocialStudies map questions that are approved.
      const grade = cleanValue(scope.gradeOrForm || "");
      const learningArea = cleanValue(scope.learningArea || "");
      const strandFilter = Array.isArray(scope.strands) ? scope.strands.map(cleanValue).filter(Boolean) : [];
      const subStrandFilter = Array.isArray(scope.subStrands) ? scope.subStrands.map(cleanValue).filter(Boolean) : [];

      const params = [];
      let where = "1=1";
      if (!isDev) { where += " AND (institution_id = ? OR institution_id IS NULL)"; params.push(institutionId); }
      where += " AND status = 'APPROVED'";
      if (grade) { where += " AND (grade_or_form = ? OR grade_or_form IS NULL OR grade_or_form = '')"; params.push(grade); }
      if (learningArea) { where += " AND learning_area = ?"; params.push(learningArea); }
      if (strandFilter.length) {
        where += ` AND (strand IS NULL OR strand IN (${strandFilter.map(() => "?").join(",")}))`;
        params.push(...strandFilter);
      }
      if (subStrandFilter.length) {
        where += ` AND (sub_strand IS NULL OR sub_strand IN (${subStrandFilter.map(() => "?").join(",")}))`;
        params.push(...subStrandFilter);
      }

      const candidatePool = await query(
        `SELECT id, institution_id, learning_area, grade_or_form, strand, sub_strand,
                bloom_level, difficulty, question_type, stem_text, mcq_json, status, source
         FROM exam_question_bank
         WHERE ${where}
         ORDER BY id DESC
         LIMIT 600`,
        params
      );
      const result = await composeBalancedExam({
        scope,
        requirements,
        candidatePool,
        context: {
          institutionId,
          examId: Number(body.exam_id) || null,
          examTitle: cleanValue(body.exam_title || ""),
          term: cleanValue(body.term || ""),
          year: cleanValue(body.year || "")
        }
      });
      await auditLog(req.user, "EXAM_BLUEPRINT_COMPOSED", "exam_versions", result.version_id || null, {
        total: result.blueprint.total,
        mcq: result.blueprint.mcq,
        structured: result.blueprint.structured
      });
      res.json(result);
    })
  );

  // =====================================================================
  // rev51: Exam QR scan ΓåÆ marks pre-fill
  // =====================================================================
  app.get(
    "/api/exam/scan",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER, ROLES.SENIOR_TEACHER, ROLES.HEAD_OF_DEPARTMENT]),
    asyncHandler(async (req, res) => {
      const serial = cleanValue(req.query?.serial || "");
      if (!serial) return res.status(400).json({ error: "serial is required." });
      const institutionId = Number(req.user.institution_id);
      const role = normalizeRole(req.user.role);
      const isDev = role === ROLES.SUPER_SYSTEM_DEVELOPER || role === ROLES.SYSTEM_DEVELOPER;
      const where = isDev ? "qr.serial = ?" : "qr.serial = ? AND qr.institution_id = ?";
      const params = isDev ? [serial] : [serial, institutionId];
      const rows = await query(
        `SELECT qr.*, l.full_name AS learner_name, l.grade, l.stream, e.title AS exam_title,
                e.subject AS learning_area, e.term, e.year
         FROM qr_tracking qr
         LEFT JOIN learners l ON l.id = qr.learner_id
         LEFT JOIN academic_exams e ON e.id = qr.exam_id
         WHERE ${where}
         LIMIT 1`,
        params
      );
      if (!rows.length) return res.json({ match: null });
      const r = rows[0];
      res.json({
        match: {
          serial: r.serial,
          learner_id: r.learner_id,
          learner_name: r.learner_name,
          grade: r.grade,
          stream: r.stream,
          exam_id: r.exam_id,
          exam_title: r.exam_title,
          learning_area: r.learning_area,
          term: r.term,
          year: r.year
        }
      });
    })
  );

  app.post(
    "/api/exam/scan/save-marks",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    asyncHandler(async (req, res) => {
      const serial = cleanValue(req.body?.serial || "");
      const marks = Number(req.body?.marks);
      if (!serial) return res.status(400).json({ error: "serial is required." });
      if (!Number.isFinite(marks) || marks < 0 || marks > 100) {
        return res.status(400).json({ error: "marks must be a number 0-100." });
      }
      const institutionId = Number(req.user.institution_id);
      const role = normalizeRole(req.user.role);
      const isDev = role === ROLES.SUPER_SYSTEM_DEVELOPER || role === ROLES.SYSTEM_DEVELOPER;
      const where = isDev ? "qr.serial = ?" : "qr.serial = ? AND qr.institution_id = ?";
      const params = isDev ? [serial] : [serial, institutionId];
      const rows = await query(
        `SELECT qr.* FROM qr_tracking qr WHERE ${where} LIMIT 1`,
        params
      );
      if (!rows.length) return res.status(404).json({ error: "Serial not found." });
      const meta = rows[0];
      const cbcBand = marks >= 75 ? "EE" : marks >= 50 ? "ME" : marks >= 25 ? "AE" : "BE";
      await query(
        `INSERT INTO learner_exam_records
          (institution_id, exam_id, learner_id, serial, marks, percentage, cbc_grade_band)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           marks = VALUES(marks),
           percentage = VALUES(percentage),
           cbc_grade_band = VALUES(cbc_grade_band),
           updated_at = NOW()`,
        [meta.institution_id, meta.exam_id, meta.learner_id, serial, marks, marks, cbcBand]
      );
      await query(`UPDATE qr_tracking SET status = 'CONSUMED', scanned_at = NOW() WHERE serial = ?`, [serial]);
      await auditLog(req.user, "EXAM_QR_MARKS_SAVED", "learner_exam_records", meta.exam_id || null, {
        serial, marks, cbc_band: cbcBand
      });
      res.json({ message: "Marks saved.", cbc_band: cbcBand });
    })
  );

  // =====================================================================
  // rev52: Template Management (multipart, versioning, restore)
  // =====================================================================
  const REV52_TEMPLATES_DIR = path.join(uploadsPath, "institution-templates");
  if (!fs.existsSync(REV52_TEMPLATES_DIR)) fs.mkdirSync(REV52_TEMPLATES_DIR, { recursive: true });
  const REV52_ALLOWED_TEMPLATE_MIME = new Set([
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/html"
  ]);
  const rev52TemplateUpload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, REV52_TEMPLATES_DIR),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || "").toLowerCase().slice(0, 8);
        cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`);
      }
    }),
    limits: { fileSize: Number(process.env.REV52_TEMPLATE_MAX_BYTES || 8 * 1024 * 1024) },
    fileFilter: (_req, file, cb) => {
      if (!REV52_ALLOWED_TEMPLATE_MIME.has(String(file.mimetype || "").toLowerCase())) {
        return cb(new Error(`Unsupported template type: ${file.mimetype}`));
      }
      cb(null, true);
    }
  });

  app.get(
    "/api/institution-templates",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const role = normalizeRole(req.user.role);
      const isDev = role === ROLES.SUPER_SYSTEM_DEVELOPER || role === ROLES.SYSTEM_DEVELOPER;
      const rows = await query(
        `SELECT id, institution_id, template_kind, title, format, storage_path, version, is_active, created_at
         FROM institution_templates
         ${isDev ? "" : "WHERE institution_id = ? OR institution_id IS NULL"}
         ORDER BY template_kind ASC, version DESC, id DESC
         LIMIT 500`,
        isDev ? [] : [institutionId]
      );
      res.json({ rows });
    })
  );

  app.post(
    "/api/institution-templates",
    auth,
    rev52TemplateUpload.single("file"),
    validateUploadedFiles({
      allowedMime: TEMPLATE_UPLOAD_MIME,
      undetectedMime: "text/html",
      maxBytes: Number(process.env.REV52_TEMPLATE_MAX_BYTES || 8 * 1024 * 1024)
    }),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const { rejectGlobalScopeBody } = require("../utils/globalTemplateGuard");
      if (rejectGlobalScopeBody(req, res)) return;
      const file = req.file;
      if (!file) return res.status(400).json({ error: "file is required." });
      const kind = cleanValue(req.body?.template_kind || "").toUpperCase().slice(0, 80);
      const title = cleanValue(req.body?.title || "").slice(0, 250);
      const format = cleanValue(req.body?.format || "PDF").toUpperCase().slice(0, 10);
      if (!kind || !title) return res.status(400).json({ error: "template_kind and title are required." });
      const role = normalizeRole(req.user.role);
      const isDev = role === ROLES.SUPER_SYSTEM_DEVELOPER || role === ROLES.SYSTEM_DEVELOPER;
      const institutionId = isDev && cleanValue(req.body?.scope || "").toUpperCase() === "GLOBAL"
        ? null
        : Number(req.user.institution_id);
      const versionRow = await query(
        `SELECT COALESCE(MAX(version), 0) AS v
         FROM institution_templates
         WHERE template_kind = ?
           AND ((institution_id <=> ?))`,
        [kind, institutionId]
      );
      const nextVersion = Number(versionRow[0]?.v || 0) + 1;
      if (institutionId) {
        await query(`UPDATE institution_templates SET is_active = 0 WHERE template_kind = ? AND institution_id = ?`, [kind, institutionId]);
      } else {
        await query(`UPDATE institution_templates SET is_active = 0 WHERE template_kind = ? AND institution_id IS NULL`, [kind]);
      }
      const storagePath = institutionId
        ? `/uploads/institution-templates/${institutionId}/${file.filename}`
        : `/uploads/institution-templates/global/${file.filename}`;
      if (institutionId) {
        const scopedDir = path.join(uploadsPath, "institution-templates", String(institutionId));
        if (!fs.existsSync(scopedDir)) fs.mkdirSync(scopedDir, { recursive: true });
        const src = path.join(uploadsPath, file.filename);
        const dest = path.join(scopedDir, file.filename);
        if (fs.existsSync(src)) {
          try { fs.renameSync(src, dest); } catch (_) { /* keep flat path if move fails */ }
        }
      }
      const result = await query(
        `INSERT INTO institution_templates
          (institution_id, template_kind, title, format, storage_path, version, is_active, uploaded_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
        [institutionId, kind, title, format, storagePath, nextVersion, req.user.id]
      );
      await auditLog(req.user, "TEMPLATE_UPLOAD", "institution_templates", result.insertId, { kind, title, version: nextVersion });
      res.status(201).json({ id: result.insertId, version: nextVersion, storage_path: storagePath });
    })
  );

  app.post(
    "/api/institution-templates/:id/restore",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      if (!id) return res.status(400).json({ error: "id required." });
      const rows = await query(
        `SELECT institution_id, template_kind FROM institution_templates WHERE id = ? LIMIT 1`,
        [id]
      );
      if (!rows.length) return res.status(404).json({ error: "Template not found." });
      const r = rows[0];
      const role = normalizeRole(req.user.role);
      const isDev = role === ROLES.SUPER_SYSTEM_DEVELOPER || role === ROLES.SYSTEM_DEVELOPER;
      const { rejectGlobalTemplateRowAccess } = require("../utils/globalTemplateGuard");
      if (rejectGlobalTemplateRowAccess(req, res, r)) return;
      if (!isDev && Number(r.institution_id) !== Number(req.user.institution_id)) {
        return res.status(403).json({ error: "Out of institution scope." });
      }
      if (r.institution_id === null) {
        await query(`UPDATE institution_templates SET is_active = 0 WHERE template_kind = ? AND institution_id IS NULL`, [r.template_kind]);
      } else {
        await query(`UPDATE institution_templates SET is_active = 0 WHERE template_kind = ? AND institution_id = ?`, [r.template_kind, r.institution_id]);
      }
      await query(`UPDATE institution_templates SET is_active = 1 WHERE id = ?`, [id]);
      await auditLog(req.user, "TEMPLATE_RESTORE", "institution_templates", id, {});
      res.json({ message: "Template version activated." });
    })
  );

  // =====================================================================
  // rev46-finalize: items 9, 27, 29, 32, 34, 35, 38, 40 + approval gate
  // =====================================================================
  const REV46_UPLOADS_DIR = path.join(uploadsPath, "admission-documents");
  if (!fs.existsSync(REV46_UPLOADS_DIR)) {
    fs.mkdirSync(REV46_UPLOADS_DIR, { recursive: true });
  }
  const rev46AdmissionDocStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, REV46_UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase().slice(0, 12);
      const safe = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`;
      cb(null, safe);
    }
  });
  const REV46_ALLOWED_DOC_MIME = new Set([
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/heic",
    "image/heif",
    "image/tiff",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ]);
  const rev46AdmissionDocUpload = multer({
    storage: rev46AdmissionDocStorage,
    limits: { fileSize: Number(process.env.REV46_DOC_MAX_BYTES || 10 * 1024 * 1024) },
    fileFilter: (_req, file, cb) => {
      if (!REV46_ALLOWED_DOC_MIME.has(String(file.mimetype || "").toLowerCase())) {
        return cb(new Error(`Unsupported file type: ${file.mimetype}`));
      }
      cb(null, true);
    }
  });

  const admissionDocUploadRateLimit = enforceRateLimit({
    bucket: "public-admission-doc-upload",
    maxRequests: Number(process.env.RATE_LIMIT_ADMISSION_DOC_UPLOAD_MAX || 10),
    windowMs: 15 * 60 * 1000
  });

  async function logAdmissionNotification({ requestId, institutionId, channel, destination, subject, body, status, error }) {
    try {
      await query(
        `INSERT INTO admission_notifications
          (institution_id, request_id, channel, destination, subject, body, status, error_message, sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${status === "SENT" ? "NOW()" : "NULL"})`,
        [
          Number(institutionId) || null,
          Number(requestId) || null,
          cleanValue(channel),
          cleanValue(destination),
          cleanValue(subject || "").slice(0, 250),
          cleanValue(body || "").slice(0, 4000),
          cleanValue(status || "QUEUED"),
          cleanValue(error || "") || null
        ]
      );
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn("[admission-notify] log failed:", err?.message);
    }
  }

  // === Item 9: Parent / Guardian directory ===
  app.get(
    "/api/admission/parents",
    auth,
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const grade = cleanValue(req.query?.grade || "");
      const stream = cleanValue(req.query?.stream || "");
      const form = cleanValue(req.query?.form || "");
      const gender = cleanValue(req.query?.gender || "");
      const year = Number(req.query?.year || 0) || null;
      const isDev =
        normalizeRole(req.user.role) === ROLES.SUPER_SYSTEM_DEVELOPER ||
        normalizeRole(req.user.role) === ROLES.SYSTEM_DEVELOPER;
      const filters = [];
      const params = [];
      if (!isDev) { filters.push("l.institution_id = ?"); params.push(institutionId); }
      if (grade) { filters.push("l.grade = ?"); params.push(grade); }
      if (stream) { filters.push("l.stream = ?"); params.push(stream); }
      if (form) { filters.push("(l.grade = ? OR l.form_name = ?)"); params.push(form, form); }
      if (gender) { filters.push("l.gender = ?"); params.push(gender); }
      if (year) { filters.push("YEAR(l.created_at) = ?"); params.push(year); }
      const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
      const learners = await query(
        `SELECT l.id, l.full_name, l.admission_number, l.upi_number, l.grade, l.stream,
                l.parent_full_name, l.parent_phone, l.parent_email, l.parent_id_number,
                l.parent_relationship, l.parent_residence, l.parent_occupation,
                l.emergency_contact_phone, l.gender, l.fee_balance,
                l.institution_id
         FROM learners l
         ${where}
         ORDER BY l.parent_full_name ASC, l.full_name ASC
         LIMIT 5000`,
        params
      );
      const grouped = new Map();
      for (const row of learners) {
        const key = (cleanValue(row.parent_id_number || "") + "|" + cleanValue(row.parent_phone || "") + "|" + cleanValue(row.parent_email || "")).toLowerCase()
          || `lid:${row.id}`;
        const existing = grouped.get(key);
        const child = {
          learner_id: row.id,
          full_name: row.full_name,
          admission_number: row.admission_number,
          upi_number: row.upi_number,
          grade: row.grade,
          stream: row.stream,
          gender: row.gender,
          fee_balance: row.fee_balance == null ? null : Number(row.fee_balance)
        };
        if (existing) {
          existing.children.push(child);
        } else {
          grouped.set(key, {
            parent_full_name: row.parent_full_name || "(unknown parent)",
            parent_phone: row.parent_phone || "",
            parent_email: row.parent_email || "",
            parent_id_number: row.parent_id_number || "",
            parent_relationship: row.parent_relationship || "",
            parent_residence: row.parent_residence || "",
            parent_occupation: row.parent_occupation || "",
            emergency_contact_phone: row.emergency_contact_phone || "",
            institution_id: row.institution_id,
            children: [child]
          });
        }
      }
      res.json({ count: grouped.size, parents: [...grouped.values()] });
    })
  );

  app.post(
    "/api/admission/parents/bulk-message",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const recipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
      const channel = cleanValue(req.body?.channel || "EMAIL").toUpperCase();
      const subject = cleanValue(req.body?.subject || "School notice");
      const body = cleanValue(req.body?.body || "");
      if (!recipients.length || !body) return res.status(400).json({ error: "recipients[] and body are required." });
      if (!["EMAIL", "SMS", "BOTH"].includes(channel)) return res.status(400).json({ error: "channel must be EMAIL/SMS/BOTH." });
      let okCount = 0;
      const failures = [];
      for (const r of recipients.slice(0, 800)) {
        const email = cleanValue(r?.email || "");
        const phone = cleanValue(r?.phone || "");
        try {
          if ((channel === "EMAIL" || channel === "BOTH") && email && emailChannelReady()) {
            await sendTransactionalEmail({ to: email, subject, text: body });
            okCount += 1;
          }
          if ((channel === "SMS" || channel === "BOTH") && phone && smsChannelReady()) {
            await sendTransactionalSms({ to: phone, text: body });
            okCount += 1;
          }
        } catch (err) {
          failures.push({ email, phone, error: err?.message || "send failed" });
        }
      }
      await auditLog(req.user, "PARENT_BULK_MESSAGE", "learners", null, {
        channel, count: recipients.length, ok_count: okCount, failures: failures.length
      });
      res.json({ requested: recipients.length, ok: okCount, failures });
    })
  );

  // === Item 29: Admission applicant accounts ===
  app.post(
    "/api/public/admission-applicant/register",
    asyncHandler(async (req, res) => {
      const email = cleanValue(req.body?.email || "").toLowerCase();
      const password = cleanValue(req.body?.password || "");
      const fullName = cleanValue(req.body?.full_name || "");
      const phone = cleanValue(req.body?.phone || "");
      const institutionId = Number(req.body?.institution_id || 0) || null;
      if (!email || !password) return res.status(400).json({ error: "email and password are required." });
      if (password.length < 10) return res.status(400).json({ error: "password must be at least 10 characters." });
      const existing = await query(
        `SELECT id FROM admission_applicants WHERE email = ? AND (institution_id <=> ?) LIMIT 1`,
        [email, institutionId]
      );
      if (existing.length) return res.status(409).json({ error: "An applicant with that email already exists." });
      const passwordHash = await hashPassword(password);
      const verifyToken = crypto.randomBytes(24).toString("hex");
      const verifyExpires = dayjs().add(48, "hour").format("YYYY-MM-DD HH:mm:ss");
      await query(
        `INSERT INTO admission_applicants
          (institution_id, email, password_hash, full_name, phone, email_verified,
           email_verification_token, email_verification_expires_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
        [institutionId, email, passwordHash, fullName || null, phone || null, verifyToken, verifyExpires]
      );
      const verifyUrl = `${cleanValue(req.headers["x-forwarded-host"] || req.get("host"))}/admission-portal.html?verify=${verifyToken}`;
      if (emailChannelReady()) {
        try {
          await sendTransactionalEmail({
            to: email,
            subject: "Verify your IMIS Admission Portal account",
            text: `Welcome.\n\nClick the link below to verify your account (valid 48h):\n${verifyUrl}\n\nIf you did not request this, ignore this email.`
          });
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn("[applicant-register] email send failed:", err?.message);
        }
      }
      res.status(201).json({ message: "Account created. Check your email for the verification link." });
    })
  );

  app.get(
    "/api/public/admission-applicant/verify",
    asyncHandler(async (req, res) => {
      const token = cleanValue(req.query?.token || "");
      if (!token) return res.status(400).json({ error: "token is required." });
      const rows = await query(
        `SELECT id FROM admission_applicants
         WHERE email_verification_token = ?
           AND email_verification_expires_at > NOW()
           AND email_verified = 0
         LIMIT 1`,
        [token]
      );
      if (!rows.length) return res.status(400).json({ error: "Verification link is invalid or expired." });
      await query(
        `UPDATE admission_applicants
         SET email_verified = 1,
             email_verification_token = NULL,
             email_verification_expires_at = NULL
         WHERE id = ?`,
        [rows[0].id]
      );
      res.json({ message: "Email verified. You may now sign in." });
    })
  );

  app.post(
    "/api/public/admission-applicant/login",
    asyncHandler(async (req, res) => {
      const email = cleanValue(req.body?.email || "").toLowerCase();
      const password = cleanValue(req.body?.password || "");
      if (!email || !password) return res.status(400).json({ error: "email and password required." });
      const rows = await query(
        `SELECT id, password_hash, email_verified, is_active, full_name
         FROM admission_applicants WHERE email = ? LIMIT 1`,
        [email]
      );
      if (!rows.length) return res.status(401).json({ error: "Invalid credentials." });
      const applicant = rows[0];
      if (!applicant.is_active) return res.status(403).json({ error: "Account inactive." });
      if (!applicant.email_verified) return res.status(403).json({ error: "Please verify your email before signing in." });
      const passwordOk = await verifyPassword(password, applicant.password_hash);
      if (!passwordOk) return res.status(401).json({ error: "Invalid credentials." });
      const token = jwt.sign(
        { applicant_id: applicant.id, kind: "admission_applicant" },
        JWT_SECRET,
        { expiresIn: "1d" }
      );
      res.json({ token, full_name: applicant.full_name || null });
    })
  );

  app.post(
    "/api/public/admission-applicant/forgot-password",
    asyncHandler(async (req, res) => {
      const email = cleanValue(req.body?.email || "").toLowerCase();
      if (!email) return res.status(400).json({ error: "email is required." });
      const rows = await query(`SELECT id FROM admission_applicants WHERE email = ? LIMIT 1`, [email]);
      if (rows.length) {
        const token = crypto.randomBytes(24).toString("hex");
        const expires = dayjs().add(2, "hour").format("YYYY-MM-DD HH:mm:ss");
        await query(
          `UPDATE admission_applicants SET password_reset_token = ?, password_reset_expires_at = ? WHERE id = ?`,
          [token, expires, rows[0].id]
        );
        const resetUrl = `${cleanValue(req.headers["x-forwarded-host"] || req.get("host"))}/admission-portal.html?reset=${token}`;
        if (emailChannelReady()) {
          try {
            await sendTransactionalEmail({
              to: email,
              subject: "IMIS Admission Portal ΓÇö password reset",
              text: `Use this link within 2 hours to reset your password:\n${resetUrl}`
            });
          } catch (err) {
            // eslint-disable-next-line no-console
            console.warn("[applicant-forgot] email send failed:", err?.message);
          }
        }
      }
      // Always 200 to avoid email enumeration.
      res.json({ message: "If the email exists, a reset link was sent." });
    })
  );

  app.post(
    "/api/public/admission-applicant/reset-password",
    asyncHandler(async (req, res) => {
      const token = cleanValue(req.body?.token || "");
      const password = cleanValue(req.body?.password || "");
      if (!token || !password) return res.status(400).json({ error: "token and password are required." });
      if (password.length < 10) return res.status(400).json({ error: "password must be at least 10 characters." });
      const rows = await query(
        `SELECT id FROM admission_applicants
         WHERE password_reset_token = ?
           AND password_reset_expires_at > NOW()
         LIMIT 1`,
        [token]
      );
      if (!rows.length) return res.status(400).json({ error: "Reset link is invalid or expired." });
      const passwordHash = await hashPassword(password);
      await query(
        `UPDATE admission_applicants
         SET password_hash = ?, password_reset_token = NULL, password_reset_expires_at = NULL
         WHERE id = ?`,
        [passwordHash, rows[0].id]
      );
      res.json({ message: "Password reset. You may now sign in." });
    })
  );

  // === Item 40: applicant document upload (scoped upload token required) ===
  app.post(
    "/api/public/admission-documents/upload",
    admissionDocUploadRateLimit,
    requireUploadToken,
    rev46AdmissionDocUpload.array("files", 6),
    validateUploadedFiles({
      allowedMime: ADMISSION_DOC_MIME,
      maxBytes: Number(process.env.REV46_DOC_MAX_BYTES || 10 * 1024 * 1024)
    }),
    asyncHandler(async (req, res) => {
      const uploadCtx = req.uploadContext || {};
      const requestId = Number(uploadCtx.admission_request_id || req.body?.request_id || 0) || null;
      const institutionId = Number(uploadCtx.institution_id || 0) || null;
      const documentType = cleanValue(req.body?.document_type || "OTHER").toUpperCase().slice(0, 60);
      const files = Array.isArray(req.files) ? req.files : [];
      const clientIp = getClientIp(req);
      if (!files.length) return res.status(400).json({ error: "No files were uploaded." });
      if (!requestId || !institutionId) {
        return res.status(400).json({ error: "Upload context is invalid." });
      }
      const stored = [];
      for (const f of files) {
        const storedPath = `/uploads/admission-documents/${f.filename}`;
        const reviewStatus = String(f.mimetype || "").toLowerCase().startsWith("image/") ? "pending" : "approved";
        const insert = await query(
          `INSERT INTO admission_documents
            (request_id, institution_id, applicant_user_id, document_type, original_filename, stored_path,
             mime_type, size_bytes, review_status, uploaded_by_ip, uploaded_by_user_id)
           VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, NULL)`,
          [
            requestId,
            institutionId,
            documentType,
            cleanValue(f.originalname || ""),
            storedPath,
            cleanValue(f.mimetype || ""),
            Number(f.size || 0),
            reviewStatus,
            clientIp || null
          ]
        );
        await registerUploadRecord({
          storedPath,
          institutionId,
          uploadedByIp: clientIp,
          mimeType: f.mimetype,
          originalFilename: f.originalname,
          sizeBytes: f.size,
          sourceTable: "admission_documents",
          sourceId: insert.insertId
        });
        stored.push({
          id: insert.insertId,
          url: storedPath,
          original_filename: f.originalname,
          mime_type: f.mimetype,
          size_bytes: f.size,
          review_status: reviewStatus
        });
      }
      await markUploadTokenUsed(uploadCtx.id);
      res.status(201).json({ uploaded: stored.length, files: stored });
    })
  );

  // === Approval gate: module access grants ===
  async function listApprovedModulesForUser(userId, institutionId) {
    if (!Number(userId) || !Number(institutionId)) return [];
    const rows = await query(
      `SELECT module_key, permission_key
       FROM module_access_grants
       WHERE user_id = ? AND institution_id = ? AND approved = 1`,
      [Number(userId), Number(institutionId)]
    );
    return rows;
  }

  app.get(
    "/api/access-grants/me",
    auth,
    asyncHandler(async (req, res) => {
      const role = normalizeRole(req.user.role);
      if (
        role === ROLES.SUPER_SYSTEM_DEVELOPER ||
        role === ROLES.SYSTEM_DEVELOPER
      ) {
        return res.json({ developer_bypass: true, grants: [] });
      }
      const grants = await listApprovedModulesForUser(req.user.id, req.user.institution_id);
      res.json({ developer_bypass: false, grants });
    })
  );

  app.get(
    "/api/access-grants/:userId",
    auth,
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION
    ]),
    asyncHandler(async (req, res) => {
      const userId = Number(req.params.userId || 0);
      if (!userId) return res.status(400).json({ error: "userId required." });
      const userRows = await query(`SELECT id, institution_id, role FROM users WHERE id = ? LIMIT 1`, [userId]);
      if (!userRows.length) return res.status(404).json({ error: "User not found." });
      const target = userRows[0];
      const reqRole = normalizeRole(req.user.role);
      if (
        [ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION].includes(reqRole) &&
        Number(target.institution_id) !== Number(req.user.institution_id)
      ) {
        return res.status(403).json({ error: "Out of institution scope." });
      }
      const grants = await query(
        `SELECT module_key, permission_key, approved, approved_at, approval_note
         FROM module_access_grants
         WHERE user_id = ? AND institution_id = ?`,
        [target.id, target.institution_id]
      );
      res.json({ user_id: target.id, institution_id: target.institution_id, grants });
    })
  );

  app.post(
    "/api/access-grants/:userId/approve",
    auth,
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION
    ]),
    asyncHandler(async (req, res) => {
      const userId = Number(req.params.userId || 0);
      const moduleKeys = Array.isArray(req.body?.module_keys) ? req.body.module_keys : [];
      const permissions = Array.isArray(req.body?.permissions) && req.body.permissions.length
        ? req.body.permissions
        : ["ACCESS"];
      const note = cleanValue(req.body?.note || "");
      if (!userId || !moduleKeys.length) return res.status(400).json({ error: "userId and module_keys[] required." });

      const userRows = await query(`SELECT id, institution_id, role FROM users WHERE id = ? LIMIT 1`, [userId]);
      if (!userRows.length) return res.status(404).json({ error: "User not found." });
      const target = userRows[0];

      const reqRole = normalizeRole(req.user.role);
      // HoI/Admin can only grant inside their institution and not for developer roles.
      if ([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION].includes(reqRole)) {
        if (Number(target.institution_id) !== Number(req.user.institution_id)) {
          return res.status(403).json({ error: "HoI/Admin can only approve users in their own institution." });
        }
        if (isAnySystemDeveloperRole(target.role)) {
          return res.status(403).json({ error: "HoI/Admin cannot approve developer-role accounts." });
        }
      }

      let approved = 0;
      for (const mk of moduleKeys) {
        for (const p of permissions) {
          // eslint-disable-next-line no-await-in-loop
          await query(
            `INSERT INTO module_access_grants
              (institution_id, user_id, module_key, permission_key, approved, approved_by_user_id, approved_at, approval_note)
             VALUES (?, ?, ?, ?, 1, ?, NOW(), ?)
             ON DUPLICATE KEY UPDATE
               approved = 1,
               approved_by_user_id = VALUES(approved_by_user_id),
               approved_at = NOW(),
               approval_note = VALUES(approval_note)`,
            [target.institution_id, target.id, cleanValue(mk).slice(0, 120), cleanValue(p).slice(0, 60), req.user.id, note || null]
          );
          approved += 1;
        }
      }
      await auditLog(req.user, "MODULE_ACCESS_GRANTED", "module_access_grants", target.id, {
        module_keys: moduleKeys, permissions, note
      });
      invalidateInstitutionModuleKeyCache(target.institution_id);
      res.json({ approved });
    })
  );

  app.post(
    "/api/access-grants/:userId/revoke",
    auth,
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION
    ]),
    asyncHandler(async (req, res) => {
      const userId = Number(req.params.userId || 0);
      const moduleKeys = Array.isArray(req.body?.module_keys) ? req.body.module_keys : [];
      if (!userId || !moduleKeys.length) return res.status(400).json({ error: "userId and module_keys[] required." });
      const userRows = await query(`SELECT id, institution_id FROM users WHERE id = ? LIMIT 1`, [userId]);
      if (!userRows.length) return res.status(404).json({ error: "User not found." });
      const target = userRows[0];
      if (
        [ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION].includes(normalizeRole(req.user.role)) &&
        Number(target.institution_id) !== Number(req.user.institution_id)
      ) {
        return res.status(403).json({ error: "Out of institution scope." });
      }
      const placeholders = moduleKeys.map(() => "?").join(", ");
      await query(
        `UPDATE module_access_grants
         SET approved = 0, approved_at = NULL, approval_note = CONCAT(COALESCE(approval_note, ''), ' [revoked]')
         WHERE user_id = ? AND institution_id = ? AND module_key IN (${placeholders})`,
        [target.id, target.institution_id, ...moduleKeys.map((m) => cleanValue(m).slice(0, 120))]
      );
      await auditLog(req.user, "MODULE_ACCESS_REVOKED", "module_access_grants", target.id, { module_keys: moduleKeys });
      invalidateInstitutionModuleKeyCache(target.institution_id);
      res.json({ revoked: moduleKeys.length });
    })
  );
}

module.exports = { registerLegacyRoutesPostCsrf };
