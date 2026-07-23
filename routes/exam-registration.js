/**
 * IMIS Exam Registration routes (Rev 306)
 */
const { ensureExamPhaseTables } = require("../src/services/examPhaseTablesService");
const regSvc = require("../src/services/examRegistrationService");
const { requireExamRole } = require("../src/utils/examRouteRoleGuard");

const REV = "rev306";

function requireRole(req, res, minLevel) {
  return requireExamRole(req, res, minLevel, REV);
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || 0) || null;
}

function mountExamRegistrationRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);
  const base = "/api/exam-engine/registration";

  app.get(
    `${base}/sessions`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const items = await regSvc.listRegistrationSessions(query, institutionId);
      res.json({ items, rev: REV });
    })
  );

  app.post(
    `${base}/sessions/:id/window`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const sessionId = Number(req.params.id);
      const result = await regSvc.setRegistrationWindow(query, institutionId, sessionId, req.body?.action, req.user?.id);
      if (auditLog) await auditLog(req.user, "EXAM_REG_WINDOW", "exam_registration_sessions", sessionId, result);
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/learners`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const items = await regSvc.fetchLearners(query, institutionId, req.query);
      res.json({ items, rev: REV });
    })
  );

  app.get(
    `${base}/candidates`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const sessionId = Number(req.query.session_id || 0);
      const items = sessionId
        ? await regSvc.listRegisteredCandidates(query, institutionId, sessionId, req.query)
        : [];
      res.json({ items, rev: REV });
    })
  );

  app.post(
    `${base}/candidates/register`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const result = await regSvc.registerCandidates(query, institutionId, req.body, req.user?.id);
      if (result.status) return res.status(result.status).json({ error: result.error, rev: REV });
      if (auditLog) await auditLog(req.user, "EXAM_CAND_REGISTER", "exam_candidate_registrations", result.session_id, { count: result.registered_count });
      res.status(201).json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/candidates/subjects`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const sessionId = Number(req.query.session_id || 0);
      const items = sessionId
        ? await regSvc.listCandidateSubjects(query, institutionId, sessionId, req.query)
        : [];
      res.json({ items, rev: REV });
    })
  );

  app.post(
    `${base}/candidates/subjects`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await regSvc.assignSubjects(query, institutionId, req.body, req.user?.id);
      if (result.status) return res.status(result.status).json({ error: result.error, rev: REV });
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/eligibility/verify`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "moderate")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await regSvc.verifyEligibility(query, institutionId, req.body, req.user?.id);
      if (result.status) return res.status(result.status).json({ error: result.error, rev: REV });
      res.json({ ...result, rev: REV });
    })
  );

  app.post(
    `${base}/candidate-numbers/generate`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "approve")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const result = await regSvc.generateCandidateNumbers(query, institutionId, req.body, req.user?.id);
      if (result.status) return res.status(result.status).json({ error: result.error, rev: REV });
      res.json({ ...result, rev: REV });
    })
  );

  app.get(
    `${base}/reports/:type`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const sessionId = Number(req.query.session_id || 0);
      const result = await regSvc.getRegistrationReport(query, institutionId, req.params.type, sessionId, req.query);
      if (result.status) return res.status(result.status).json({ error: result.error, rev: REV });
      res.json({ ...result, rev: REV, format: req.query.format || "json" });
    })
  );

  app.get(
    `${base}/analytics`,
    ...guard,
    asyncHandler(async (req, res) => {
      if (!requireRole(req, res, "view")) return;
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const sessionId = Number(req.query.session_id || 0) || null;
      const data = await regSvc.getRegistrationAnalytics(query, institutionId, sessionId);
      res.json({ ...data, rev: REV });
    })
  );
}

module.exports = { mountExamRegistrationRoutes, REV };
