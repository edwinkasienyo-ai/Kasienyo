"use strict";

const {
  REV,
  ensureLessonReminderTables,
  getSettings,
  saveSettings,
  buildPreview,
  buildManualPreview,
  sendManualReminder,
  fetchFormOptions,
  fetchTeacherSlots,
  sendRemindersForInstitution,
  listLogs
} = require("../src/services/lessonReminderService");

const LESSON_REMINDER_ROLES = [
  "SUPER_SYSTEM_DEVELOPER",
  "SYSTEM_DEVELOPER",
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "ICT_MANAGER",
  "ADMIN",
  "SYSTEM_ADMINISTRATOR",
  "DIRECTOR_OF_STUDIES"
];

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(
      req.user,
      req.query?.institution_id || req.body?.institution_id
    );
  }
  return Number(req.user?.institution_id || 0) || null;
}

function mountLessonReminders(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth, enforceRole ? enforceRole(LESSON_REMINDER_ROLES) : null].filter(Boolean);

  app.get(
    "/api/lesson-reminders/health",
    ...guard,
    asyncHandler(async (_req, res) => {
      await ensureLessonReminderTables(query);
      res.json({ rev: REV, status: "ok", module: "lesson-reminders" });
    })
  );

  app.get(
    "/api/lesson-reminders/settings",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const settings = await getSettings(query, institutionId);
      res.json({ rev: REV, settings });
    })
  );

  app.put(
    "/api/lesson-reminders/settings",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const settings = await saveSettings(query, institutionId, req.body || {}, req.user?.id);
      if (typeof auditLog === "function") {
        await auditLog(req, "LESSON_REMINDER_SETTINGS_UPDATE", "lesson_reminders", institutionId, req.body || {});
      }
      res.json({ rev: REV, settings, message: "Lesson reminder settings saved." });
    })
  );

  app.get(
    "/api/lesson-reminders/preview",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const preview = await buildPreview(query, institutionId, req.query?.date || null);
      res.json(preview);
    })
  );

  app.post(
    "/api/lesson-reminders/send-now",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const settings = await getSettings(query, institutionId);
      const channels = req.body?.channels || settings.channels;
      const result = await sendRemindersForInstitution(query, institutionId, {
        triggeredBy: "manual",
        targetDate: req.body?.date || null,
        channels
      });
      if (typeof auditLog === "function") {
        await auditLog(req, "LESSON_REMINDER_SEND_NOW", "lesson_reminders", institutionId, {
          lesson_date: result.lesson_date,
          sent: result.sent,
          failed: result.failed
        });
      }
      res.json({ rev: REV, ...result, message: "Lesson reminders dispatched." });
    })
  );

  app.get(
    "/api/lesson-reminders/form-options",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const options = await fetchFormOptions(query, institutionId);
      res.json({ rev: REV, ...options });
    })
  );

  app.get(
    "/api/lesson-reminders/teacher-slots",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const teacherProfileId = Number(req.query?.teacher_profile_id || 0);
      if (!teacherProfileId) return res.status(400).json({ error: "teacher_profile_id is required." });
      const slots = await fetchTeacherSlots(query, institutionId, teacherProfileId);
      res.json({ rev: REV, slots });
    })
  );

  app.post(
    "/api/lesson-reminders/preview-manual",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const preview = await buildManualPreview(query, institutionId, req.body || {});
      if (preview.error) return res.status(400).json({ error: preview.error });
      res.json(preview);
    })
  );

  app.post(
    "/api/lesson-reminders/send-manual",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const settings = await getSettings(query, institutionId);
      const channels = req.body?.channels || settings.channels;
      const result = await sendManualReminder(query, institutionId, req.body || {}, {
        triggeredBy: "manual-single",
        channels
      });
      if (typeof auditLog === "function") {
        await auditLog(req, "LESSON_REMINDER_SEND_MANUAL", "lesson_reminders", institutionId, {
          teacher_name: result.teacher_name,
          lesson_date: result.lesson_date,
          status: result.status
        });
      }
      res.json({ ...result, message: "Manual lesson reminder dispatched." });
    })
  );

  app.get(
    "/api/lesson-reminders/logs",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const rows = await listLogs(query, institutionId, req.query?.limit);
      res.json({ rev: REV, rows });
    })
  );
}

module.exports = { mountLessonReminders, LESSON_REMINDER_ROLES };
