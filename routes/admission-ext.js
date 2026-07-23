"use strict";

const { ROLES } = require("../src/config/constants");
const {
  buildQrDataUrlForVerifyUrl,
  buildQrPngBufferForVerifyUrl,
  verifyUrlForSerial
} = require("../src/services/meritDocumentSerialService");

const gradeVacancyStore = new Map();

function mountAdmissionExtRoutes(app, deps) {
  const {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforceRole,
    MODULE_KEYS,
    query,
    auditLog,
    cleanValue,
    resolveTenantInstitutionId,
    assertInstitutionScopeAccess,
    isSuperSystemDeveloperRole,
    parseStoredJson
  } = deps;

  let gradeVacancyTableReady = false;

  async function ensureGradeVacancyTable() {
    if (gradeVacancyTableReady) return true;
    try {
      await query(
        `CREATE TABLE IF NOT EXISTS admission_grade_vacancies (
          id BIGINT NOT NULL AUTO_INCREMENT,
          institution_id BIGINT NOT NULL,
          grade_or_form VARCHAR(80) NOT NULL,
          open_seats INT NOT NULL DEFAULT 0,
          visible_on_portal TINYINT(1) NOT NULL DEFAULT 1,
          updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_admission_grade_vacancy (institution_id, grade_or_form)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
      );
      gradeVacancyTableReady = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  async function loadGradeVacancies(institutionId) {
    const hasTable = await ensureGradeVacancyTable();
    if (hasTable) {
      const rows = await query(
        `SELECT institution_id, grade_or_form, open_seats, visible_on_portal
         FROM admission_grade_vacancies
         WHERE institution_id = ?
         ORDER BY grade_or_form ASC`,
        [institutionId]
      ).catch(() => []);
      if (rows.length) return rows;
    }
    return (gradeVacancyStore.get(Number(institutionId)) || []).slice();
  }

  async function saveGradeVacancy(institutionId, entry) {
    const hasTable = await ensureGradeVacancyTable();
    if (hasTable) {
      await query(
        `INSERT INTO admission_grade_vacancies (institution_id, grade_or_form, open_seats, visible_on_portal)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           open_seats = VALUES(open_seats),
           visible_on_portal = VALUES(visible_on_portal),
           updated_at = CURRENT_TIMESTAMP`,
        [institutionId, entry.grade_or_form, entry.open_seats, entry.visible_on_portal ? 1 : 0]
      );
      return loadGradeVacancies(institutionId);
    }
    const list = (gradeVacancyStore.get(Number(institutionId)) || []).filter(
      (row) => String(row.grade_or_form || "") !== entry.grade_or_form
    );
    list.push(entry);
    gradeVacancyStore.set(Number(institutionId), list);
    return list.slice();
  }

  async function resolveInstitutionId(req) {
    const institutionId = resolveTenantInstitutionId(req);
    if (!institutionId) return { error: "Institution scope is required.", status: 400 };
    const scopeError = await assertInstitutionScopeAccess(
      req,
      institutionId,
      "You can only access admission data within your institution."
    );
    if (scopeError) return { error: scopeError.error, status: scopeError.status };
    return { institutionId };
  }

  app.get(
    "/api/admission/learners/registration-dashboard",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const scoped = await resolveInstitutionId(req);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const instId = scoped.institutionId;
      const [totals] = await query(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN LOWER(COALESCE(gender, '')) IN ('male', 'm') THEN 1 ELSE 0 END) AS male,
           SUM(CASE WHEN LOWER(COALESCE(gender, '')) IN ('female', 'f') THEN 1 ELSE 0 END) AS female,
           SUM(CASE WHEN LOWER(COALESCE(biometric_status, 'none')) IN ('complete', 'registered', 'verified') THEN 1 ELSE 0 END) AS with_biometric
         FROM learners
         WHERE institution_id = ?`,
        [instId]
      );
      const termRows = await query(
        `SELECT COUNT(*) AS admissions_this_term
         FROM learners
         WHERE institution_id = ?
           AND (
             date_of_admission >= DATE_SUB(CURDATE(), INTERVAL 4 MONTH)
             OR created_at >= DATE_SUB(NOW(), INTERVAL 4 MONTH)
           )`,
        [instId]
      ).catch(() => [{ admissions_this_term: 0 }]);
      const byGrade = await query(
        `SELECT COALESCE(NULLIF(TRIM(grade), ''), NULLIF(TRIM(form_name), ''), 'Unassigned') AS grade,
                COUNT(*) AS count
         FROM learners
         WHERE institution_id = ?
         GROUP BY COALESCE(NULLIF(TRIM(grade), ''), NULLIF(TRIM(form_name), ''), 'Unassigned')
         ORDER BY grade ASC`,
        [instId]
      );
      res.json({
        total: Number(totals?.total || 0),
        male: Number(totals?.male || 0),
        female: Number(totals?.female || 0),
        with_biometric: Number(totals?.with_biometric || 0),
        admissions_this_term: Number(termRows[0]?.admissions_this_term || 0),
        by_grade: byGrade.map((row) => ({
          grade: row.grade,
          count: Number(row.count || 0)
        }))
      });
    })
  );

  app.get(
    "/api/admission/learners/biometric-dashboard",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const scoped = await resolveInstitutionId(req);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const [stats] = await query(
        `SELECT
           SUM(CASE WHEN LOWER(COALESCE(biometric_status, 'none')) IN ('complete', 'registered', 'verified') THEN 1 ELSE 0 END) AS registered,
           SUM(CASE WHEN LOWER(COALESCE(biometric_status, 'none')) IN ('none', '') OR biometric_status IS NULL THEN 1 ELSE 0 END) AS missing,
           SUM(CASE WHEN LOWER(COALESCE(biometric_status, '')) = 'partial' THEN 1 ELSE 0 END) AS partial,
           SUM(CASE WHEN LOWER(COALESCE(biometric_status, '')) IN ('pending', 'deferred', 'later') THEN 1 ELSE 0 END) AS pending
         FROM learners
         WHERE institution_id = ?`,
        [scoped.institutionId]
      );
      res.json({
        registered: Number(stats?.registered || 0),
        missing: Number(stats?.missing || 0),
        partial: Number(stats?.partial || 0),
        pending: Number(stats?.pending || 0)
      });
    })
  );

  app.get(
    "/api/admission/learners/biometric-pending",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const scoped = await resolveInstitutionId(req);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const kind = cleanValue(req.query?.kind || "learner").toLowerCase();
      const grade = cleanValue(req.query?.grade || "");
      const staffRole = cleanValue(req.query?.role || "");
      const search = cleanValue(req.query?.q || "");
      let rows = [];

      if (kind === "staff") {
        const teacherRows = await query(
          `SELECT id, full_name, 'Teacher' AS role, employment_status AS status,
                  COALESCE(biometric_status, 'none') AS biometric_status
           FROM teacher_profiles
           WHERE institution_id = ?
             AND (
               biometric_status IS NULL
               OR TRIM(biometric_status) = ''
               OR LOWER(biometric_status) IN ('none', 'pending', 'partial', 'deferred', 'later')
             )`,
          [scoped.institutionId]
        ).catch(() => []);
        const supportRows = await query(
          `SELECT id, full_name, COALESCE(job_title, staff_category, 'Support Staff') AS role,
                  employment_status AS status, COALESCE(biometric_status, 'none') AS biometric_status
           FROM non_teaching_staff_profiles
           WHERE institution_id = ?
             AND (
               biometric_status IS NULL
               OR TRIM(biometric_status) = ''
               OR LOWER(biometric_status) IN ('none', 'pending', 'partial', 'deferred', 'later')
             )`,
          [scoped.institutionId]
        ).catch(() => []);
        rows = [...teacherRows, ...supportRows].map((row) => ({
          id: row.id,
          full_name: row.full_name,
          role: row.role,
          staff_type: row.role,
          status: row.status || "Active",
          biometric_status: row.biometric_status || "none",
          kind: "staff"
        }));
        if (staffRole) {
          const needle = staffRole.toLowerCase();
          rows = rows.filter((row) =>
            [row.role, row.staff_type, row.full_name].some((v) => String(v || "").toLowerCase().includes(needle))
          );
        }
      } else {
        const params = [scoped.institutionId];
        let sql = `
          SELECT id, full_name, grade, form_name, stream, status, learner_system_id,
                 COALESCE(biometric_status, 'none') AS biometric_status
          FROM learners
          WHERE institution_id = ?
            AND (
              biometric_status IS NULL
              OR TRIM(biometric_status) = ''
              OR LOWER(biometric_status) IN ('none', 'pending', 'partial', 'deferred', 'later')
            )`;
        if (grade) {
          sql += " AND (grade = ? OR form_name = ?)";
          params.push(grade, grade);
        }
        sql += " ORDER BY full_name ASC LIMIT 500";
        const learnerRows = await query(sql, params);
        rows = learnerRows.map((row) => ({
          id: row.id,
          full_name: row.full_name,
          grade: row.grade || row.form_name,
          stream: row.stream,
          status: row.status || "Active",
          learner_system_id: row.learner_system_id,
          biometric_status: row.biometric_status || "none",
          kind: "learner"
        }));
      }

      if (search) {
        const needle = search.toLowerCase();
        rows = rows.filter((row) => String(row.full_name || "").toLowerCase().includes(needle));
      }

      res.json({ rows });
    })
  );

  app.post(
    "/api/admission/demo-data",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      return res.status(410).json({
        error: "Admission demo data is disabled. Register real learners under the institution instead."
      });
    })
  );

  app.get(
    "/api/admission/grade-vacancies",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER
    ]),
    asyncHandler(async (req, res) => {
      const scoped = await resolveInstitutionId(req);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const vacancies = await loadGradeVacancies(scoped.institutionId);
      res.json({ vacancies });
    })
  );

  app.post(
    "/api/admission/grade-vacancies",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER
    ]),
    asyncHandler(async (req, res) => {
      const scoped = await resolveInstitutionId(req);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const gradeOrForm = cleanValue(req.body?.grade_or_form || req.body?.grade || "");
      const openSeats = Math.max(0, Number(req.body?.open_seats || 0));
      const visibleOnPortal = req.body?.visible_on_portal !== false;
      if (!gradeOrForm) return res.status(400).json({ error: "grade_or_form is required." });
      const next = await saveGradeVacancy(scoped.institutionId, {
        institution_id: scoped.institutionId,
        grade_or_form: gradeOrForm,
        open_seats: openSeats,
        visible_on_portal: visibleOnPortal
      });
      await auditLog(req.user, "ADMISSION_GRADE_VACANCY_SAVE", "admission_grade_vacancies", scoped.institutionId, {
        grade_or_form: gradeOrForm,
        open_seats: openSeats,
        visible_on_portal: visibleOnPortal
      });
      res.json({ message: "Grade vacancy saved.", vacancies: next });
    })
  );

  app.get(
    "/api/public/online-admission/grade-vacancies",
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.query?.institution_id || 0);
      if (!institutionId) return res.status(400).json({ error: "institution_id is required." });
      const vacancies = (await loadGradeVacancies(institutionId)).filter((row) => row.visible_on_portal !== false);
      res.json({ vacancies });
    })
  );

  function resolveAdmissionVerifyUrl(reference, verifyUrl) {
    const direct = String(verifyUrl || "").trim();
    if (direct) return direct;
    const ref = String(reference || "").trim();
    if (!ref) return "";
    return verifyUrlForSerial(ref);
  }

  const admissionDocGuard = [
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.TEACHER
    ])
  ];

  app.post(
    "/api/admission/documents/qr-dataurl",
    ...admissionDocGuard,
    asyncHandler(async (req, res) => {
      const reference = String(req.body?.reference || req.body?.reference_no || req.body?.serialNo || "").trim();
      const verifyUrl = resolveAdmissionVerifyUrl(reference, req.body?.verifyUrl || req.body?.url);
      if (!verifyUrl) return res.status(400).json({ error: "reference or verifyUrl required." });
      const qrDataUrl = await buildQrDataUrlForVerifyUrl(verifyUrl);
      if (!qrDataUrl) return res.status(503).json({ error: "QR generation unavailable." });
      res.json({ qrDataUrl, verifyUrl, reference: reference || null });
    })
  );

  app.get(
    "/api/admission/documents/qr.png",
    ...admissionDocGuard,
    asyncHandler(async (req, res) => {
      const reference = String(req.query?.reference || req.query?.reference_no || req.query?.serialNo || "").trim();
      const verifyUrl = resolveAdmissionVerifyUrl(reference, req.query?.verifyUrl || req.query?.url);
      if (!verifyUrl) return res.status(400).json({ error: "reference or verifyUrl required." });
      const png = await buildQrPngBufferForVerifyUrl(verifyUrl);
      if (!png) return res.status(503).json({ error: "QR generation unavailable." });
      res.set("Content-Type", "image/png");
      res.set("Cache-Control", "private, max-age=3600");
      res.send(png);
    })
  );
}

module.exports = { mountAdmissionExtRoutes };
