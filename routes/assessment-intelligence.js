"use strict";

const REV = "rev-aic-phase1-v2";
const formativeAnalytics = require("../src/services/analytics/formativeAnalytics");
const summativeAnalytics = require("../src/services/analytics/summativeAnalytics");

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(
      req.user,
      req.query?.institution_id || req.body?.institution_id
    );
  }
  return Number(req.user?.institution_id || req.query?.institution_id || 0) || null;
}

function mountAssessmentIntelligence(app, deps = {}) {
  const { auth, asyncHandler, query, enforceRole } = deps;
  if (!app || !auth || !query) return;

  const guard = [
    auth,
    deps.enforceModuleAccess?.(deps.MODULE_KEYS?.DASHBOARD),
    deps.enforcePermission?.(deps.PERMISSIONS?.VIEW)
  ].filter(Boolean);

  const writeGuard = [
    auth,
    enforceRole ? enforceRole(["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "HEAD_OF_INSTITUTION", "HEAD_OF_INSTITUTION_2", "DIRECTOR_OF_STUDIES", "ICT_MANAGER", "ADMIN"]) : null
  ].filter(Boolean);

  app.get(
    "/api/assessment-intelligence/health",
    ...guard,
    asyncHandler(async (_req, res) => {
      await formativeAnalytics.ensureFormativeTable();
      res.json({ rev: REV, status: "ok", phase: 1 });
    })
  );

  app.get(
    "/api/assessment-intelligence/formative/learner/:learnerId",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "institution_id required." });
      const learnerId = Number(req.params.learnerId || 0);
      const term = String(req.query.term || "Term Two");
      const academicYear = String(req.query.academic_year || req.query.year || new Date().getFullYear());
      const profile = await formativeAnalytics.getLearnerFormativeProfile(query, {
        institutionId,
        learnerId,
        term,
        academicYear
      });
      res.json({ rev: REV, institution_id: institutionId, term, academic_year: academicYear, profile });
    })
  );

  app.get(
    "/api/assessment-intelligence/summative/class",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      if (!institutionId || !batchId) {
        return res.status(400).json({ error: "institution_id and batch_id are required." });
      }
      const report = await summativeAnalytics.getClassSummativeReport(query, {
        institutionId,
        batchId,
        grade: req.query.grade || null,
        stream: req.query.stream || null
      });
      res.json({ rev: REV, institution_id: institutionId, batch_id: batchId, report });
    })
  );

  app.get(
    "/api/assessment-intelligence/summative/overview",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      if (!institutionId || !batchId) {
        return res.status(400).json({ error: "institution_id and batch_id are required." });
      }
      const overview = await summativeAnalytics.getSchoolSummativeOverview(query, { institutionId, batchId });
      res.json({ rev: REV, institution_id: institutionId, batch_id: batchId, overview });
    })
  );

  app.get(
    "/api/assessment-intelligence/summative/term-comparison",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "institution_id required." });
      const comparison = await summativeAnalytics.getTermComparison(query, {
        institutionId,
        learnerId: Number(req.query.learner_id || 0) || null,
        batchId: Number(req.query.batch_id || 0) || null,
        currentTerm: req.query.term || "Term Two",
        previousTerm: req.query.previous_term || null,
        academicYear: req.query.academic_year || new Date().getFullYear()
      });
      res.json({ rev: REV, institution_id: institutionId, comparison });
    })
  );

  app.get(
    "/api/assessment-intelligence/centre/summary",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      const learnerId = Number(req.query.learner_id || 0);
      const term = String(req.query.term || "Term Two");
      const previousTerm = String(req.query.previous_term || summativeAnalytics.previousTermLabel(term));
      const academicYear = String(req.query.academic_year || new Date().getFullYear());

      const [summative, formative, termComparison] = await Promise.all([
        batchId
          ? summativeAnalytics.getClassSummativeReport(query, { institutionId, batchId, grade: req.query.grade, stream: req.query.stream })
          : null,
        learnerId
          ? formativeAnalytics.getLearnerFormativeProfile(query, { institutionId, learnerId, term, academicYear })
          : null,
        (batchId || learnerId)
          ? summativeAnalytics.getTermComparison(query, {
            institutionId,
            learnerId: learnerId || null,
            batchId: batchId || null,
            currentTerm: term,
            previousTerm,
            academicYear
          })
          : { curMean: null, prevMean: null, change: null, trend: "insufficient-data" }
      ]);

      const missingCount = formative?.missing?.length || 0;
      const formativeCompletion = formative
        ? Math.max(0, 100 - Math.min(100, missingCount * 5))
        : null;

      const formativeCards = {
        meanScore: summative?.mean ?? null,
        passRate: summative?.passRate ?? null,
        formativeCompletion,
        missingAssessments: missingCount,
        interventionFlags: summative && summative.passRate < 60 ? 1 : 0
      };

      res.json({
        rev: REV,
        institution_id: institutionId,
        batch_id: batchId || null,
        cards: formativeCards,
        formativeCards,
        termComparison,
        summative,
        formative
      });
    })
  );

  app.post(
    "/api/assessment-intelligence/formative/record",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const payload = { ...(req.body || {}), institution_id: institutionId };
      const result = await formativeAnalytics.recordFormativeAssessment(payload, req.user || {});
      res.status(201).json({ rev: REV, ...result });
    })
  );
}

module.exports = { mountAssessmentIntelligence };
