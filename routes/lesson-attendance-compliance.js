"use strict";

const {
  REV,
  LESSON_STATUSES,
  TEACHER_ATTENDANCE_STATUSES,
  SUBMODULE_KEYS,
  ensureLatcTables,
  seedLatcDemo,
  dashboardStats,
  lessonRegister,
  teacherAttendance,
  learnerAttendance,
  monitoringCentre,
  recoveryCentre,
  complianceCentre,
  analyticsReports,
  auditCentre,
  remindersStub,
  aiRecommendationsStub,
  exportReports,
  dashboardWidget,
  latcAudit
} = require("../src/services/lessonAttendanceComplianceService");

const toNum = (v) => Number(v || 0);
const cleanValue = (v) => (v == null ? "" : String(v).trim());
const todayStr = () => new Date().toISOString().slice(0, 10);

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || 0) || null;
}

function mountLessonAttendanceCompliance(app, deps = {}) {
  const { auth, asyncHandler, query, enforceModuleAccess, enforcePermission, PERMISSIONS, MODULE_KEYS } = deps;
  if (!app || !auth || !query) return;
  const moduleKey = MODULE_KEYS?.ATTENDANCE || "attendance";
  const viewGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.VIEW)].filter(Boolean);
  const editGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.EDIT || PERMISSIONS?.VIEW)].filter(Boolean);

  app.get("/api/lesson-attendance-compliance/health", ...viewGuard, asyncHandler(async (_req, res) => {
    res.json({ rev: REV, status: "ok", module: "lesson-attendance-compliance", submodules: SUBMODULE_KEYS });
  }));

  app.get("/api/lesson-attendance-compliance/meta", ...viewGuard, asyncHandler(async (_req, res) => {
    res.json({ rev: REV, lesson_statuses: LESSON_STATUSES, teacher_statuses: TEACHER_ATTENDANCE_STATUSES, submodules: SUBMODULE_KEYS, reminder_schedule: "30/15/5 min before lesson start", integrations: { timetable_linked: true, leave_linked: true, recovery_linked: true } });
  }));

  app.post("/api/lesson-attendance-compliance/seed-demo", ...editGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (!institutionId) return res.status(400).json({ error: "Institution scope required for seeding." });
    const result = await seedLatcDemo(query, institutionId, req.user?.id);
    await latcAudit(query, institutionId, req.user, "LATC_SEED_REQUEST", "seed", null, null, "Seed demo requested", result, req);
    res.json({ rev: REV, ...result });
  }));

  app.get("/api/lesson-attendance-compliance/dashboard", ...viewGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (institutionId) await seedLatcDemo(query, institutionId, req.user?.id);
    res.json({ rev: REV, ...(await dashboardStats(query, institutionId)) });
  }));

  app.get("/api/lesson-attendance-compliance/lesson-register", ...viewGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (institutionId) await seedLatcDemo(query, institutionId, req.user?.id);
    const rows = await lessonRegister(query, institutionId, { date: cleanValue(req.query.date), grade: cleanValue(req.query.grade), stream: cleanValue(req.query.stream), status: cleanValue(req.query.status) });
    res.json({ rev: REV, rows, demo: !institutionId });
  }));

  app.get("/api/lesson-attendance-compliance/teacher-lesson-attendance", ...viewGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (institutionId) await seedLatcDemo(query, institutionId, req.user?.id);
    const rows = await teacherAttendance(query, institutionId, { date: cleanValue(req.query.date), status: cleanValue(req.query.status) });
    res.json({ rev: REV, rows, demo: !institutionId });
  }));

  app.get("/api/lesson-attendance-compliance/learner-lesson-attendance", ...viewGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (institutionId) await seedLatcDemo(query, institutionId, req.user?.id);
    const rows = await learnerAttendance(query, institutionId, { date: cleanValue(req.query.date), grade: cleanValue(req.query.grade) });
    res.json({ rev: REV, rows, demo: !institutionId });
  }));

  app.get("/api/lesson-attendance-compliance/lesson-monitoring", ...viewGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (institutionId) await seedLatcDemo(query, institutionId, req.user?.id);
    res.json({ rev: REV, ...(await monitoringCentre(query, institutionId)), demo: !institutionId });
  }));

  app.get("/api/lesson-attendance-compliance/lesson-recovery", ...viewGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (institutionId) await seedLatcDemo(query, institutionId, req.user?.id);
    res.json({ rev: REV, ...(await recoveryCentre(query, institutionId)) });
  }));

  app.post("/api/lesson-attendance-compliance/lesson-recovery", ...editGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
    const body = req.body || {};
    const result = await query(`INSERT INTO imis_latc_recoveries (institution_id, lesson_id, lesson_ref, reason, planned_date, planned_time, status, owner_name, notes, created_by_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [institutionId, toNum(body.lesson_id) || null, cleanValue(body.lesson_ref) || null, cleanValue(body.reason) || "Lesson recovery planned", cleanValue(body.planned_date) || todayStr(), cleanValue(body.planned_time) || "15:40", cleanValue(body.status) || "Planned", cleanValue(body.owner_name) || (req.user?.name || req.user?.username || "Unknown"), cleanValue(body.notes) || null, req.user?.id || null]);
    await latcAudit(query, institutionId, req.user, "LATC_RECOVERY_CREATE", "recovery", result.insertId, cleanValue(body.lesson_ref), "Recovery record created", body, req);
    res.status(201).json({ message: "Recovery plan saved.", id: result.insertId });
  }));

  app.get("/api/lesson-attendance-compliance/teaching-compliance", ...viewGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (institutionId) await seedLatcDemo(query, institutionId, req.user?.id);
    res.json({ rev: REV, ...(await complianceCentre(query, institutionId)), demo: !institutionId });
  }));

  app.get("/api/lesson-attendance-compliance/lesson-analytics", ...viewGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (institutionId) await seedLatcDemo(query, institutionId, req.user?.id);
    res.json({ rev: REV, ...(await analyticsReports(query, institutionId)), demo: !institutionId });
  }));

  app.get("/api/lesson-attendance-compliance/lesson-audit", ...viewGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    res.json({ rev: REV, rows: await auditCentre(query, institutionId, req.query.limit), demo: !institutionId });
  }));

  app.get("/api/lesson-attendance-compliance/reminders", ...viewGuard, asyncHandler(async (_req, res) => res.json({ rev: REV, ...remindersStub() })));
  app.get("/api/lesson-attendance-compliance/ai-recommendations", ...viewGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const analytics = institutionId ? await analyticsReports(query, institutionId) : { ai: { predictions: [] } };
    res.json({ rev: REV, ...aiRecommendationsStub(), predictions: analytics.ai?.predictions || [] });
  }));

  for (const role of ["tsc", "principal", "teacher", "institution", "department"]) {
    app.get(`/api/lesson-attendance-compliance/widgets/${role}`, ...viewGuard, asyncHandler(async (req, res) => {
      await ensureLatcTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedLatcDemo(query, institutionId, req.user?.id);
      res.json(await dashboardWidget(query, institutionId, role));
    }));
  }

  app.get("/api/lesson-attendance-compliance/reports/:format", ...viewGuard, asyncHandler(async (req, res) => {
    await ensureLatcTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (institutionId) await seedLatcDemo(query, institutionId, req.user?.id);
    const report = await exportReports(query, institutionId, cleanValue(req.params.format).toLowerCase(), { date: req.query.date });
    res.setHeader("Content-Type", report.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${report.filename}"`);
    return res.send(report.payload);
  }));
}

module.exports = { mountLessonAttendanceCompliance };
