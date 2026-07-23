/**
 * IMIS Enterprise Face Biometric Identity & Attendance API (rev355)
 */
const REV = "rev488";

const {
  ensureBiometricTables,
  ENROLLMENT_STEPS,
  getEnrollmentStepsPublic,
  getRandomLivenessChallenge,
  QUALITY_THRESHOLD,
  getOrCreateProfile,
  saveEnrollmentStep,
  completeEnrollment,
  clearEnrollmentStep,
  verifyFace,
  checkDuplicateFace,
  clockBiometricAttendance,
  lookupAttendanceUsername,
  getProfileSummary,
  getVerificationHistory,
  getAttendanceDashboard,
  recalculateBiometrics,
  registerDeviceTrust,
  bioAudit
} = require("../src/services/biometricPlatformService");

function cleanValue(v) {
  if (v == null) return "";
  return String(v).trim();
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || 0) || null;
}

function clientIp(req) {
  return String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
}

function mountBiometricRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog, enforceModuleAccess, enforcePermission, PERMISSIONS, MODULE_KEYS } = deps;
  if (!app || !auth || !query) return;

  const moduleKey = MODULE_KEYS?.ATTENDANCE || "attendance";
  const viewGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.VIEW)].filter(Boolean);
  const editGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.EDIT || PERMISSIONS?.VIEW)].filter(Boolean);

  app.get(
    "/api/biometric/health",
    ...viewGuard,
    asyncHandler(async (_req, res) => {
      res.json({ rev: REV, status: "ok", enrollment_steps: ENROLLMENT_STEPS.length, steps: ENROLLMENT_STEPS });
    })
  );

  app.get(
    "/api/biometric/enrollment/steps",
    ...viewGuard,
    asyncHandler(async (_req, res) => {
      res.json({ steps: getEnrollmentStepsPublic(), quality_threshold: QUALITY_THRESHOLD });
    })
  );

  app.get(
    "/api/biometric/liveness/challenge",
    ...viewGuard,
    asyncHandler(async (_req, res) => {
      res.json({ challenge: getRandomLivenessChallenge() });
    })
  );

  app.post(
    "/api/biometric/enroll/start",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });

      const body = req.body || {};
      if (!body.consent_given) return res.status(400).json({ error: "Biometric consent is required." });

      const profile = await getOrCreateProfile(query, institutionId, body);
      await bioAudit(query, institutionId, req.user, "BIO_ENROLL_START", "biometric_profiles", profile.id, profile.id, "Enrollment started", body, clientIp(req));
      res.json({ message: "Enrollment session started.", profile_id: profile.id, steps: ENROLLMENT_STEPS });
    })
  );

  app.post(
    "/api/biometric/enroll/step",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });

      const body = req.body || {};
      const profileId = Number(body.profile_id || 0);
      if (!profileId) return res.status(400).json({ error: "profile_id required." });

      const rows = await query(
        `SELECT * FROM biometric_profiles WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`,
        [profileId, institutionId]
      );
      if (!rows[0]) return res.status(404).json({ error: "Profile not found." });

      const result = await saveEnrollmentStep(query, institutionId, rows[0], body);
      if (result.enrollment_status === "enrolled") {
        await completeEnrollment(query, institutionId, profileId);
      }
      await bioAudit(query, institutionId, req.user, "BIO_ENROLL_STEP", "biometric_templates", null, profileId, `Step ${body.step_key}`, body, clientIp(req));
      res.json({ message: "Enrollment step saved.", ...result, profile_id: profileId });
    })
  );

  app.post(
    "/api/biometric/enroll/complete",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const profileId = Number(req.body?.profile_id || 0);
      if (!institutionId || !profileId) return res.status(400).json({ error: "Institution and profile_id required." });
      const result = await completeEnrollment(query, institutionId, profileId);
      await bioAudit(query, institutionId, req.user, "BIO_ENROLL_COMPLETE", "biometric_profiles", profileId, profileId, "Enrollment completed", result, clientIp(req));
      res.json({ message: "Face enrollment complete.", ...result, profile_id: profileId });
    })
  );

  app.post(
    "/api/biometric/enroll/clear",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const profileId = Number(req.body?.profile_id || 0);
      const stepKey = cleanValue(req.body?.step_key) || null;
      if (!institutionId || !profileId) {
        return res.status(400).json({ error: "Institution and profile_id required." });
      }
      const result = await clearEnrollmentStep(query, institutionId, profileId, stepKey || null);
      if (result.error) return res.status(result.status || 400).json({ error: result.error });
      await bioAudit(
        query,
        institutionId,
        req.user,
        "BIO_ENROLL_CLEAR",
        "biometric_templates",
        null,
        profileId,
        stepKey ? `Cleared step ${stepKey}` : "Cleared all captures",
        result,
        clientIp(req)
      );
      res.json({ message: stepKey ? "Capture removed." : "All captures removed.", ...result, profile_id: profileId });
    })
  );

  app.get(
    "/api/biometric/profile/:personType/:personId",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const summary = await getProfileSummary(query, institutionId, req.params.personType, req.params.personId);
      res.json(summary);
    })
  );

  app.post(
    "/api/biometric/duplicate-check",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const vector = req.body?.embedding || req.body?.vector;
      if (!institutionId || !Array.isArray(vector)) return res.status(400).json({ error: "Institution and embedding required." });
      const result = await checkDuplicateFace(query, institutionId, vector, Number(req.body?.exclude_profile_id || 0) || null);
      res.json(result);
    })
  );

  app.post(
    "/api/biometric/verify",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const payload = { ...req.body, ip_address: clientIp(req) };
      const result = await verifyFace(query, institutionId, payload);
      await bioAudit(query, institutionId, req.user, "BIO_VERIFY", "biometric_verifications", result.verification_id, result.profile?.id, result.message, payload, clientIp(req));
      res.json(result);
    })
  );

  app.post(
    "/api/biometric/attendance/lookup",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const username = cleanValue(req.body?.username);
      const category = cleanValue(req.body?.staff_category || req.body?.category);
      const result = await lookupAttendanceUsername(query, institutionId, username, category);
      if (!result.ok) return res.status(404).json(result);
      res.json(result);
    })
  );

  app.post(
    "/api/biometric/attendance/clock",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const body = { ...req.body, browser: req.headers["user-agent"] };
      const result = await clockBiometricAttendance(query, institutionId, body, req.user, clientIp(req));
      if (!result.ok) return res.status(403).json(result);
      auditLog?.(req.user, "BIO_ATTENDANCE_CLOCK", "biometric_attendance", result.attendance_id, body);
      res.json(result);
    })
  );

  app.get(
    "/api/biometric/dashboard",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) {
        return res.json({
          demo: true,
          date: new Date().toISOString().slice(0, 10),
          stats: { present: 42, absent: 8, late: 5, early_departures: 2, clocked_in: 45, clocked_out: 38, pending_verification: 6, enrolled: 120 },
          by_department: [{ department: "Sciences", total: 12 }, { department: "Languages", total: 10 }],
          trends: []
        });
      }
      const date = cleanValue(req.query?.date) || new Date().toISOString().slice(0, 10);
      const data = await getAttendanceDashboard(query, institutionId, date);
      res.json(data);
    })
  );

  app.get(
    "/api/biometric/verification-history/:profileId",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const profileId = Number(req.params.profileId || 0);
      if (!institutionId || !profileId) return res.status(400).json({ error: "Invalid scope." });
      const rows = await getVerificationHistory(query, institutionId, profileId);
      res.json({ rows });
    })
  );

  app.post(
    "/api/biometric/recalculate/:profileId",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const profileId = Number(req.params.profileId || 0);
      if (!institutionId || !profileId) return res.status(400).json({ error: "Invalid scope." });
      const result = await recalculateBiometrics(query, institutionId, profileId);
      await bioAudit(query, institutionId, req.user, "BIO_RECALCULATE", "biometric_profiles", profileId, profileId, "Biometrics recalculated", result, clientIp(req));
      res.json({ message: "Biometric template recalculated.", ...result });
    })
  );

  app.post(
    "/api/biometric/device/register",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      await registerDeviceTrust(query, institutionId, req.body || {});
      res.json({ message: "Device registered." });
    })
  );

  app.post(
    "/api/biometric/exam/verify-invigilator",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const result = await verifyFace(query, institutionId, { ...req.body, verification_type: "exam_invigilator", ip_address: clientIp(req) });
      res.json({ ...result, exam_role: "invigilator", room_assignment: req.body?.room || null, paper_assignment: req.body?.paper_code || null });
    })
  );

  app.post(
    "/api/biometric/exam/verify-examiner",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const result = await verifyFace(query, institutionId, { ...req.body, verification_type: "exam_examiner", ip_address: clientIp(req) });
      res.json({ ...result, exam_role: "examiner", marking_session: req.body?.marking_session || null });
    })
  );

  app.post(
    "/api/biometric/attendance/override",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureBiometricTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const body = req.body || {};
      const ins = await query(
        `INSERT INTO attendance_exceptions (institution_id, exception_type, reason, override_by, override_at, status, audit_json)
         VALUES (?, ?, ?, ?, NOW(), 'Approved', ?)`,
        [
          institutionId,
          cleanValue(body.exception_type) || "manual_override",
          cleanValue(body.reason) || "Supervisor override",
          req.user?.name || req.user?.username || "Supervisor",
          JSON.stringify({ ...body, ip: clientIp(req), user_id: req.user?.id })
        ]
      );
      await bioAudit(query, institutionId, req.user, "BIO_ATTENDANCE_OVERRIDE", "attendance_exceptions", ins.insertId, body.profile_id, "Manual attendance override", body, clientIp(req));
      res.json({ message: "Override recorded with audit trail.", id: ins.insertId });
    })
  );
}

module.exports = { mountBiometricRoutes, REV };
