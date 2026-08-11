"use strict";

const REV = "rev-aa-v9";
const curriculumEngine = require("../src/services/assessmentAcademic/curriculumEngine");
const { buildLearningAreaLookup, LEARNING_AREA_ALIAS_MAP } = require("../src/services/assessmentAcademic/learningAreaLookup");
const { proposeBatchNumber, generateBatchNumber } = require("../src/services/assessmentAcademic/batchNumberService");
const { runAutomaticGrading } = require("../src/services/assessmentAcademic/automaticGradingService");
const { fetchScopedMarks } = require("../src/services/assessmentAcademic/scopedMarksService");
const { DEFAULT_KCSE_BOUNDARIES } = require("../src/services/assessmentAcademic/curriculum844Boundaries");
const scopeCatalog = require("../src/services/assessmentAcademic/scopeCatalogService");
const aaCatalog = require("../src/services/assessmentAcademic/assessmentAcademicCatalogService");
const strandsEditorSvc = require("../src/services/assessmentAcademic/strandsCurriculumEditorService");
const questionBankEditorSvc = require("../src/services/assessmentAcademic/questionBankEditorService");
const cacheService = require("../src/services/cacheService");
const examWorkflow = require("../src/services/examWorkflowPipelineService");

const AA_CATALOG_TTL = Math.max(300, Number(process.env.AA_CATALOG_CACHE_TTL_SECONDS || 600));

async function cachedAaCatalog(namespace, institutionId, parts, loader) {
  const { value, hit } = await cacheService.getOrSet(
    `aa_catalog_${namespace}`,
    { institutionId: Number(institutionId), ...parts },
    AA_CATALOG_TTL,
    loader
  );
  return { ...(value || {}), cache_hit: hit };
}

async function resolveInstitution(deps, req) {
  const requested = Number(req.query?.institution_id || req.body?.institution_id || 0);
  if (deps.resolvePlatformServiceInstitutionScope) {
    const scoped = await deps.resolvePlatformServiceInstitutionScope(req.user, requested || null);
    if (scoped) return scoped;
  }
  const fromUser = Number(req.user?.institution_id || 0);
  if (fromUser) return fromUser;
  if (requested) return requested;
  return null;
}

function institutionRequiredResponse(res, req) {
  const role = String(req.user?.role || "").toUpperCase().replace(/\s+/g, "_");
  const cross = ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "MOD", "TSC"].includes(role);
  return res.status(400).json({
    error: cross
      ? "Institution scope required. Select an institution on the Enterprise dashboard, then retry (institution_id query param)."
      : "Institution scope required."
  });
}

function mountAssessmentAcademicRoutes(app, deps = {}) {
  const {
    auth,
    asyncHandler,
    query,
    MODULE_KEYS,
    enforceModuleAccess,
    enforceAnyModuleAccess,
    enforcePermission,
    PERMISSIONS
  } = deps;
  if (!app || !auth || !query) return;

  const moduleKeys = [
    MODULE_KEYS?.CBC_CURRICULUM_EDITOR || "cbc-curriculum-editor",
    MODULE_KEYS?.ACADEMIC_EXAMS || "academic-exams",
    MODULE_KEYS?.ACADEMIC_MARKS || "academic-marks"
  ].filter(Boolean);

  const guard = [
    auth,
    enforceAnyModuleAccess
      ? enforceAnyModuleAccess(moduleKeys)
      : enforceModuleAccess?.(MODULE_KEYS?.CBC_CURRICULUM_EDITOR || "cbc-curriculum-editor"),
    enforcePermission?.(PERMISSIONS?.VIEW)
  ].filter(Boolean);

  app.get(
    "/api/assessment-academic/health",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json({
        rev: REV,
        status: "ok",
        module: "assessment-academic",
        curriculum_map: curriculumEngine.CURRICULUM_BY_GRADE
      });
    })
  );

  app.get(
    "/api/assessment-academic/batches",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const statusFilter = String(req.query.batch_status || "all").trim().toLowerCase();
      const fast = ["1", "true", "yes"].includes(String(req.query.fast || "").trim().toLowerCase());
      const filterKey = { statusFilter, fast };
      const loader = () =>
        scopeCatalog.listBatches(query, institutionId, {
          academic_year: String(req.query.academic_year || "").trim(),
          term: String(req.query.term || "").trim(),
          exam_session: String(req.query.exam_session || "").trim(),
          batch_status: statusFilter === "all" ? "" : statusFilter,
          skip_enrich: fast ? "1" : "0"
        });
      let batches;
      let cacheHit = false;
      if (fast) {
        const cached = await cachedAaCatalog("batches_fast", institutionId, filterKey, async () => {
          const rows = await loader();
          return { batches: rows };
        });
        batches = cached.batches || [];
        cacheHit = Boolean(cached.cache_hit);
      } else {
        batches = await loader();
      }
      const preferred = fast
        ? scopeCatalog.pickPreferredFromBatches(batches)
        : await scopeCatalog.resolvePreferredScope(query, institutionId, batches);
      res.json({
        rev: REV,
        institution_id: institutionId,
        batches,
        preferred_batch_id: preferred.batch_id,
        preferred_grade: preferred.grade,
        preferred_batch_number: preferred.batch_number,
        fast,
        cache_hit: Boolean(cacheHit)
      });
    })
  );

  app.get(
    "/api/assessment-academic/scope/grades",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      if (!institutionId || !batchId) return res.status(400).json({ error: "batch_id required." });
      const grades = await scopeCatalog.listGradesForBatch(query, institutionId, batchId);
      res.json({ rev: REV, batch_id: batchId, grades });
    })
  );

  app.get(
    "/api/assessment-academic/scope/streams",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      const grade = String(req.query.grade || "").trim();
      if (!institutionId || !batchId || !grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      const streams = await scopeCatalog.listStreamsForBatchGrade(query, institutionId, batchId, grade);
      res.json({ rev: REV, batch_id: batchId, grade, streams });
    })
  );

  app.get(
    "/api/assessment-academic/catalog/meta",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const meta = await cachedAaCatalog("meta", institutionId, {}, () =>
        scopeCatalog.getCatalogMeta(query, institutionId)
      );
      res.json({ rev: REV, institution_id: institutionId, ...meta });
    })
  );

  app.get(
    "/api/assessment-academic/catalog/batch-generation",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const t0 = Date.now();
      const catalog = await cachedAaCatalog("batch_generation", institutionId, {}, () =>
        aaCatalog.getBatchGenerationCatalog(query, institutionId)
      );
      res.json({ rev: REV, institution_id: institutionId, elapsed_ms: Date.now() - t0, ...catalog });
    })
  );

  app.get(
    "/api/assessment-academic/catalog/learning-areas",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const grade = String(req.query.grade || "").trim();
      if (!institutionId || !grade) return res.status(400).json({ error: "grade required." });
      const t0 = Date.now();
      const data = await cachedAaCatalog("learning_areas", institutionId, { grade }, () =>
        aaCatalog.getLearningAreasForGrade(query, institutionId, grade)
      );
      res.json({ rev: REV, institution_id: institutionId, elapsed_ms: Date.now() - t0, ...data });
    })
  );

  app.get(
    "/api/assessment-academic/catalog/structure-variants",
    ...guard,
    asyncHandler(async (req, res) => {
      const grade = String(req.query.grade || "").trim();
      const learningArea = String(req.query.learning_area || req.query.learningArea || "").trim();
      if (!grade || !learningArea) {
        return res.status(400).json({ error: "grade and learning_area required." });
      }
      const variants = aaCatalog.getStructureVariantsForLa(grade, learningArea);
      const variantList = Array.isArray(variants) ? variants : [];
      res.json({
        rev: REV,
        grade,
        learning_area: learningArea,
        variants: variantList,
        sub_struct_opts: aaCatalog.SUB_STRUCT_OPTS,
        exam_type_opts: aaCatalog.EXAM_TYPE_OPTS,
        source: "legacy: imis-exam-workflow-pipeline.js getLaStructureVariants + SUB_STRUCT_OPTS + question-bank exam types"
      });
    })
  );

  app.get(
    "/api/assessment-academic/catalog/streams",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const grade = String(req.query.grade || "").trim();
      const batchId = Number(req.query.batch_id || 0);
      if (!institutionId || !grade) return res.status(400).json({ error: "grade required." });
      const t0 = Date.now();
      const data = await aaCatalog.getStreamsForGrade(query, institutionId, grade, batchId);
      res.json({ rev: REV, institution_id: institutionId, elapsed_ms: Date.now() - t0, ...data });
    })
  );

  app.get(
    "/api/assessment-academic/catalog/planning",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const t0 = Date.now();
      const catalog = await cachedAaCatalog("planning", institutionId, {}, () =>
        aaCatalog.getPlanningCatalog(query, institutionId)
      );
      res.json({ rev: REV, institution_id: institutionId, elapsed_ms: Date.now() - t0, ...catalog });
    })
  );

  app.get(
    "/api/assessment-academic/catalog/exam-generation",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const t0 = Date.now();
      const catalog = await cachedAaCatalog("exam_generation", institutionId, {}, () =>
        aaCatalog.getExamGenerationCatalog(query, institutionId)
      );
      res.json({ rev: REV, institution_id: institutionId, elapsed_ms: Date.now() - t0, ...catalog });
    })
  );

  app.get(
    "/api/assessment-academic/catalog/in-session",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      const grade = String(req.query.grade || "").trim();
      if (!institutionId) return institutionRequiredResponse(res, req);
      const t0 = Date.now();
      const catalog = await cachedAaCatalog("in_session", institutionId, { batchId, grade }, () =>
        aaCatalog.getInSessionCatalog(query, institutionId, batchId, grade)
      );
      res.json({ rev: REV, institution_id: institutionId, elapsed_ms: Date.now() - t0, ...catalog });
    })
  );

  app.post(
    "/api/assessment-academic/batches/:id/activate",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await examWorkflow.activateBatch(query, institutionId, Number(req.params.id));
      if (result?.error) return res.status(result.status || 400).json({ rev: REV, ...result });
      res.json({ rev: REV, ...result, message: "Batch activated for marks entry and reporting." });
    })
  );

  app.post(
    "/api/assessment-academic/batches/:id/deactivate",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await examWorkflow.deactivateBatch(query, institutionId, Number(req.params.id));
      if (result?.error) return res.status(result.status || 400).json({ rev: REV, ...result });
      res.json({ rev: REV, ...result, message: "Batch deactivated." });
    })
  );

  app.post(
    "/api/assessment-academic/session/entry-window",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const batchId = Number(req.body?.batch_id || 0);
      if (!batchId) return res.status(400).json({ error: "batch_id required." });
      const result = await examWorkflow.saveEntryAuthBatchDates(
        query,
        institutionId,
        batchId,
        req.body?.entry_start || req.body?.entryStart,
        req.body?.entry_end || req.body?.entryEnd,
        {
          open_window: req.body?.action === "open" || req.body?.open_window === true,
          close_window: req.body?.action === "close" || req.body?.close_window === true,
          notify_window: req.body?.notify_window === true
        }
      );
      if (result?.error) return res.status(result.status || 400).json({ rev: REV, ...result });
      res.json({ rev: REV, ...result });
    })
  );

  app.delete(
    "/api/assessment-academic/batches/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await examWorkflow.deleteBatch(query, institutionId, Number(req.params.id), {
        force: req.query.force === "1" || req.body?.force === true
      });
      if (result?.error) return res.status(result.status || 400).json({ rev: REV, ...result });
      res.json({ rev: REV, ...result });
    })
  );

  app.get(
    "/api/assessment-academic/curriculum/strands-editor",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const grade = String(req.query.grade || "").trim();
      const learning_area = String(req.query.learning_area || "").trim();
      const data = await strandsEditorSvc.loadStrands(query, institutionId, grade, learning_area);
      res.json({ rev: REV, institution_id: institutionId, ...data });
    })
  );

  app.post(
    "/api/assessment-academic/curriculum/strands-editor/save",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await strandsEditorSvc.saveStrands(query, institutionId, req.user?.id, req.body || {});
      res.json({ rev: REV, institution_id: institutionId, ...result });
    })
  );

  app.get(
    "/api/assessment-academic/curriculum/strands-editor/entry",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const data = await strandsEditorSvc.loadEntry(query, institutionId, {
        grade: req.query.grade,
        learning_area: req.query.learning_area,
        strand: req.query.strand,
        sub_strand: req.query.sub_strand
      });
      res.json({ rev: REV, institution_id: institutionId, ...data });
    })
  );

  app.post(
    "/api/assessment-academic/curriculum/strands-editor/entry",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await strandsEditorSvc.saveEntry(query, institutionId, req.user?.id, req.body || {});
      res.json({ rev: REV, institution_id: institutionId, ...result });
    })
  );

  app.post(
    "/api/assessment-academic/curriculum/strands-editor/entry/delete",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await strandsEditorSvc.deleteEntry(query, institutionId, req.body || {});
      res.json({ rev: REV, institution_id: institutionId, ...result });
    })
  );

  app.get(
    "/api/assessment-academic/question-bank/database",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const data = await questionBankEditorSvc.listDatabase(query, institutionId, {
        grade: req.query.grade,
        learning_area: req.query.learning_area
      });
      res.json({ rev: REV, institution_id: institutionId, ...data });
    })
  );

  app.post(
    "/api/assessment-academic/question-bank/database/delete",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await questionBankEditorSvc.deletePack(query, institutionId, req.body || {});
      res.json({ rev: REV, institution_id: institutionId, ...result });
    })
  );

  app.get(
    "/api/assessment-academic/question-bank/pack",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const structures = String(req.query.structures || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const data = await questionBankEditorSvc.loadPack(query, institutionId, {
        grade: req.query.grade,
        learning_area: req.query.learning_area,
        strand: req.query.strand,
        sub_strand: req.query.sub_strand,
        structures
      });
      res.json({
        rev: REV,
        institution_id: institutionId,
        structure_options: questionBankEditorSvc.STRUCTURE_OPTIONS,
        ...data
      });
    })
  );

  app.post(
    "/api/assessment-academic/question-bank/pack",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await questionBankEditorSvc.savePack(query, institutionId, req.user?.id, req.body || {});
      res.json({ rev: REV, institution_id: institutionId, ...result });
    })
  );

  app.get(
    "/api/assessment-academic/curriculum/strands-catalog",
    ...guard,
    asyncHandler(async (req, res) => {
      const cbcLibrary = require("../src/config/cbcLibrary");
      const learning_area = String(req.query.learning_area || "").trim();
      const selected_level = String(req.query.selected_level || req.query.grade || "").trim();
      if (!learning_area || !selected_level) {
        return res.json({ rev: REV, strand_groups: [], source: "empty" });
      }
      const parseGradeNum = (label) => {
        const m = String(label || "").match(/grade\s*(\d+)/i);
        return m ? Number(m[1]) : 0;
      };
      const levels = [];
      const n = parseGradeNum(selected_level);
      if (n >= 1 && n <= 3) {
        for (let i = 1; i <= n; i += 1) levels.push(`Grade ${i}`);
      } else if (n >= 4 && n <= 6) {
        for (let i = 4; i <= n; i += 1) levels.push(`Grade ${i}`);
      } else if (n >= 7 && n <= 9) {
        for (let i = 7; i <= n; i += 1) levels.push(`Grade ${i}`);
      } else if (selected_level) {
        levels.push(selected_level);
      }
      const strand_groups = levels
        .map((level) => ({
          level,
          strands: cbcLibrary.getStrandsForLearningArea(learning_area, level)
        }))
        .filter((g) => g.strands.length);
      res.json({ rev: REV, learning_area, selected_level, strand_groups, source: "cbcLibrary" });
    })
  );

  app.get(
    "/api/assessment-academic/curriculum/substrands-catalog",
    ...guard,
    asyncHandler(async (req, res) => {
      const cbcLibrary = require("../src/config/cbcLibrary");
      const learning_area = String(req.query.learning_area || "").trim();
      const strand = String(req.query.strand || "").trim();
      const level = String(req.query.level || req.query.grade || "").trim();
      if (!learning_area || !strand || !level) {
        return res.json({ rev: REV, sub_strands: [], source: "empty" });
      }
      const sub_strands = cbcLibrary.getSubStrandsForStrand(learning_area, strand, level);
      res.json({ rev: REV, learning_area, strand, level, sub_strands, source: "cbcLibrary" });
    })
  );

  app.get(
    "/api/assessment-academic/performance-summary",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      const grade = String(req.query.grade || "").trim();
      const stream = String(req.query.stream || "").trim();
      if (!institutionId || !batchId) {
        return res.status(400).json({ error: "batch_id required." });
      }
      if (!grade) {
        return res.status(400).json({ error: "grade required (use All for all registered grades)." });
      }
      const t0 = Date.now();
      const summary = await scopeCatalog.getPerformanceSummary(query, {
        institutionId,
        batchId,
        grade,
        stream
      });
      res.json({ rev: REV, institution_id: institutionId, batch_id: batchId, grade, stream: stream || "All", elapsed_ms: Date.now() - t0, ...summary });
    })
  );

  const analyticsService = require("../src/services/assessmentAcademic/analyticsService");
  const reportsCentreService = require("../src/services/assessmentAcademic/reportsCentreService");

  function scopedQueryParams(req) {
    return {
      institutionId: Number(req.query.institution_id || req.user?.institution_id || 0),
      batchId: Number(req.query.batch_id || 0),
      grade: String(req.query.grade || "").trim(),
      stream: String(req.query.stream || "").trim(),
      learnerId: Number(req.query.learner_id || 0)
    };
  }

  app.get(
    "/api/assessment-academic/analytics/teacher-performance",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const scope = scopedQueryParams(req);
      scope.institutionId = institutionId;
      if (!institutionId || !scope.batchId || !scope.grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      res.json({ rev: REV, ...(await analyticsService.getTeacherPerformanceAnalytics(query, scope)) });
    })
  );

  app.get(
    "/api/assessment-academic/analytics/learning-area",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const scope = scopedQueryParams(req);
      scope.institutionId = institutionId;
      if (!institutionId || !scope.batchId || !scope.grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      res.json({ rev: REV, ...(await analyticsService.getLearningAreaAnalytics(query, scope)) });
    })
  );

  app.get(
    "/api/assessment-academic/analytics/competency",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const scope = scopedQueryParams(req);
      scope.institutionId = institutionId;
      if (!institutionId || !scope.batchId || !scope.grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      res.json({ rev: REV, ...(await analyticsService.getCompetencyAnalytics(query, scope)) });
    })
  );

  app.get(
    "/api/assessment-academic/analytics/trend",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const scope = scopedQueryParams(req);
      scope.institutionId = institutionId;
      if (!institutionId || !scope.grade) {
        return res.status(400).json({ error: "grade required." });
      }
      res.json({ rev: REV, ...(await analyticsService.getTrendAnalytics(query, scope)) });
    })
  );

  app.get(
    "/api/assessment-academic/analytics/intelligence-summary",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const scope = scopedQueryParams(req);
      scope.institutionId = institutionId;
      if (!institutionId || !scope.batchId || !scope.grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      res.json({ rev: REV, ...(await analyticsService.getAssessmentIntelligenceSummary(query, scope)) });
    })
  );

  app.get(
    "/api/assessment-academic/reports/progress/:learnerId",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const scope = { institutionId, learnerId: Number(req.params.learnerId || 0) };
      if (!institutionId || !scope.learnerId) {
        return res.status(400).json({ error: "learnerId required." });
      }
      const data = await reportsCentreService.getProgressReport(query, scope);
      if (data?.error) return res.status(data.status || 404).json(data);
      res.json({ rev: REV, ...data });
    })
  );

  app.get(
    "/api/assessment-academic/reports/batch-learners",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const scope = scopedQueryParams(req);
      scope.institutionId = institutionId;
      if (!institutionId || !scope.batchId) {
        return res.status(400).json({ error: "batch_id required." });
      }
      const learners = await reportsCentreService.getBatchLearnerList(query, scope);
      res.json({ rev: REV, learners, count: learners.length });
    })
  );

  app.get(
    "/api/assessment-academic/reports/cbc-summary",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const scope = scopedQueryParams(req);
      scope.institutionId = institutionId;
      if (!institutionId || !scope.batchId || !scope.grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      res.json({ rev: REV, ...(await reportsCentreService.getCbcReportsSummary(query, scope)) });
    })
  );

  app.get(
    "/api/assessment-academic/reports/transcript",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const scope = scopedQueryParams(req);
      scope.institutionId = institutionId;
      if (!institutionId || !scope.batchId || !scope.grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      res.json({ rev: REV, ...(await reportsCentreService.getTranscriptData(query, scope)) });
    })
  );

  app.get(
    "/api/assessment-academic/reports/certificates",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const scope = scopedQueryParams(req);
      scope.institutionId = institutionId;
      if (!institutionId || !scope.batchId || !scope.grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      res.json({ rev: REV, ...(await reportsCentreService.getCertificatesData(query, scope)) });
    })
  );

  app.get(
    "/api/assessment-academic/reports/result-slips",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const scope = scopedQueryParams(req);
      scope.institutionId = institutionId;
      if (!institutionId || !scope.batchId || !scope.grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      res.json({ rev: REV, ...(await reportsCentreService.getResultSlipsData(query, scope)) });
    })
  );

  app.post(
    "/api/assessment-academic/marks/save",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await examWorkflow.saveMarks(
        query,
        institutionId,
        req.body || {},
        req.user?.id,
        req.user?.role,
        { source: "assessment-academic", ip: req.ip, user_agent: req.get("user-agent") }
      );
      if (result?.error) return res.status(result.status || 400).json({ rev: REV, ...result });
      res.json({ rev: REV, ...result });
    })
  );

  app.post(
    "/api/assessment-academic/batches/manual-generate",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await examWorkflow.generateManualBatch(
        query,
        institutionId,
        req.body || {},
        req.user?.id
      );
      if (result?.error) return res.status(result.status || 400).json({ rev: REV, ...result });
      if (deps.auditLog) {
        await deps.auditLog(req.user, "AA_MANUAL_BATCH", "exam_batch_numbers", result.id, result);
      }
      res.status(201).json({ rev: REV, ...result });
    })
  );

  app.get(
    "/api/assessment-academic/marks",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      const grade = String(req.query.grade || "").trim();
      const stream = String(req.query.stream || "").trim();
      if (!institutionId || !batchId || !grade) {
        return res.status(400).json({ error: "Required: batch_id, grade (institution from session)." });
      }
      const t0 = Date.now();
      const data = await fetchScopedMarks(query, { institutionId, batchId, grade, stream });
      const withMarks = await fetchScopedMarks(query, {
        institutionId,
        batchId,
        grade,
        stream,
        onlyWithMarks: true
      });
      res.json({
        rev: REV,
        institution_id: institutionId,
        batch_id: batchId,
        grade,
        stream: stream || "All",
        count: data.learners.length,
        learners_with_marks: withMarks.learners.length,
        learning_areas: data.learningAreas,
        learning_area_source: data.learningAreas.length ? "marks+catalog" : "none",
        lookup_size: data.lookup.size,
        elapsed_ms: Date.now() - t0,
        learners: data.learners
      });
    })
  );

  app.get(
    "/api/assessment-academic/result-processing/ranking",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      const grade = String(req.query.grade || "").trim();
      const stream = String(req.query.stream || "").trim();
      if (!institutionId || !batchId || !grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      const t0 = Date.now();
      const report = await runAutomaticGrading(query, { institutionId, batchId, grade, stream });
      const ranked = [...(report.learners || [])].sort((a, b) => (a.rank || 999) - (b.rank || 999));
      res.json({
        rev: REV,
        elapsed_ms: Date.now() - t0,
        learner_count: ranked.length,
        registered_learners: report.registered_learners ?? null,
        learners_with_marks: report.learners_with_marks ?? ranked.length,
        learners: ranked
      });
    })
  );

  app.get(
    "/api/assessment-academic/result-processing/subject-analysis",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      const grade = String(req.query.grade || "").trim();
      const stream = String(req.query.stream || "").trim();
      if (!institutionId || !batchId || !grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      const t0 = Date.now();
      const report = await runAutomaticGrading(query, { institutionId, batchId, grade, stream });
      res.json({
        rev: REV,
        elapsed_ms: Date.now() - t0,
        learning_area_means: report.learning_area_means || {},
        grade_mean: report.grade_mean,
        learner_count: report.learner_count
      });
    })
  );

  app.get(
    "/api/assessment-academic/result-processing/stream-analysis",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      const grade = String(req.query.grade || "").trim();
      const stream = String(req.query.stream || "").trim();
      if (!institutionId || !batchId || !grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      const t0 = Date.now();
      const report = await runAutomaticGrading(query, { institutionId, batchId, grade, stream });
      res.json({
        rev: REV,
        elapsed_ms: Date.now() - t0,
        stream_means: report.stream_means || {},
        learner_count: report.learner_count
      });
    })
  );

  app.get(
    "/api/assessment-academic/batch-status",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      if (!institutionId || !batchId) return res.status(400).json({ error: "batch_id required." });
      const rows = await query(
        `SELECT id, batch_number, academic_year, term, exam_session, grade, status, updated_at
         FROM exam_batch_numbers WHERE institution_id = ? AND id = ? LIMIT 1`,
        [institutionId, batchId]
      );
      const batch = rows[0];
      if (!batch) return res.status(404).json({ error: "Batch not found." });
      const [reg, marks] = await Promise.all([
        query(
          `SELECT COUNT(*) AS c FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=?`,
          [institutionId, batchId]
        ),
        query(
          `SELECT COUNT(DISTINCT learner_id) AS c FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
          [institutionId, batchId]
        )
      ]);
      res.json({
        rev: REV,
        batch,
        registrations: Number(reg[0]?.c || 0),
        learners_with_marks: Number(marks[0]?.c || 0)
      });
    })
  );

  app.post(
    "/api/assessment-academic/marks/bulk",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await examWorkflow.saveMarksBulk(
        query,
        institutionId,
        req.body || {},
        req.user?.id,
        req.user?.role,
        { source: "assessment-academic-bulk" }
      );
      if (result?.error) return res.status(result.status || 400).json({ rev: REV, ...result });
      res.json({ rev: REV, ...result });
    })
  );

  app.get(
    "/api/assessment-academic/result-processing/automatic-grading",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.query.batch_id || 0);
      const grade = String(req.query.grade || "").trim();
      const stream = String(req.query.stream || "").trim();
      if (!institutionId || !batchId || !grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      const report = await runAutomaticGrading(query, { institutionId, batchId, grade, stream });
      res.json({ rev: REV, ...report });
    })
  );

  app.post(
    "/api/assessment-academic/result-processing/automatic-grading",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.body?.batch_id || req.query?.batch_id || 0);
      const grade = String(req.body?.grade || req.query?.grade || "").trim();
      const stream = String(req.body?.stream || req.query?.stream || "").trim();
      if (!institutionId || !batchId || !grade) {
        return res.status(400).json({ error: "batch_id and grade required." });
      }
      const boundaries844 = Array.isArray(req.body?.boundaries_844) ? req.body.boundaries_844 : undefined;
      const report = await runAutomaticGrading(
        query,
        { institutionId, batchId, grade, stream },
        { boundaries844 }
      );
      res.json({ rev: REV, ...report });
    })
  );

  app.post(
    "/api/assessment-academic/grade/batch",
    ...guard,
    asyncHandler(async (req, res) => {
      const grade = String(req.body?.grade || req.query?.grade || "").trim();
      const learners = Array.isArray(req.body?.learners) ? req.body.learners : [];
      if (!grade || !learners.length) {
        return res.status(400).json({ error: "grade and learners[] required." });
      }
      const curriculum = curriculumEngine.getCurriculumType(grade);
      const markKeys = [];
      learners.forEach((row) => {
        Object.keys(row.marks || row).forEach((k) => {
          if (!["learner_id", "full_name", "stream", "marks", "markKeys", "learningAreas"].includes(k)) {
            markKeys.push(k);
          }
        });
      });
      const lookup = buildLearningAreaLookup([...new Set(markKeys)]);
      const t0 = Date.now();
      const graded = learners.map((row) => ({
        learner_id: row.learner_id,
        full_name: row.full_name,
        stream: row.stream,
        result: curriculumEngine.gradeLearner(grade, row)
      }));
      res.json({
        rev: REV,
        grade,
        curriculum,
        lookup_size: lookup.size,
        elapsed_ms: Date.now() - t0,
        learners: graded
      });
    })
  );

  app.post(
    "/api/assessment-academic/batch-number/generate",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const result = await generateBatchNumber(query, {
        institutionId,
        grade: req.body?.grade || req.query?.grade,
        academicYear: req.body?.academic_year || req.query?.academic_year,
        term: req.body?.term || req.query?.term,
        assessmentType: req.body?.assessment_type || req.query?.assessment_type || "ET"
      });
      res.json({ rev: REV, institution_id: institutionId, ...result });
    })
  );

  app.get(
    "/api/assessment-academic/batch-number/propose",
    ...guard,
    asyncHandler(async (req, res) => {
      res.json({
        rev: REV,
        proposed: proposeBatchNumber({
          institutionCode: req.query.institution_code,
          grade: req.query.grade,
          academicYear: req.query.academic_year,
          term: req.query.term,
          assessmentType: req.query.assessment_type,
          sequence: req.query.seq
        })
      });
    })
  );

  app.get(
    "/api/assessment-academic/844-boundaries",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json({
        rev: REV,
        boundaries: DEFAULT_KCSE_BOUNDARIES,
        note: "Override via POST automatic-grading boundaries_844[] when KNEC adjusts cutoffs."
      });
    })
  );

  app.get(
    "/api/assessment-academic/alias-map",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json({ rev: REV, alias_map: LEARNING_AREA_ALIAS_MAP });
    })
  );

  const { buildProvisionalMeritListReport } = require("../src/services/assessmentAcademic/reports/provisionalMeritListService");
  const { sendProvisionalMeritListPdf } = require("../src/services/assessmentAcademic/reports/provisionalMeritListPdf");

  function aaClientIp(req) {
    const xf = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    return xf || req.ip || req.socket?.remoteAddress || "";
  }

  app.get(
    "/api/assessment-academic/reports/provisional-merit-list/:batchId",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const batchId = Number(req.params.batchId || 0);
      if (!batchId) return res.status(400).json({ error: "batchId required." });
      const report = await buildProvisionalMeritListReport(query, institutionId, batchId, {
        grade: String(req.query.grade || "").trim(),
        stream: String(req.query.stream || "").trim(),
        fresh: req.query.fresh === "1" || req.query.fresh === "true",
        is_final: req.query.final === "1" || req.query.final === "true",
        ip: aaClientIp(req),
        user: {
          id: req.user?.id,
          full_name: req.user?.full_name || req.user?.name,
          username: req.user?.username,
          role: req.user?.role
        }
      });
      if (report?.error) {
        return res.status(report.status || 500).json({
          error: report.error,
          message: report.message || report.error,
          pending: report.pending,
          rev: REV
        });
      }
      res.json({ rev: REV, report, batch_id: batchId, document_type: "provisional" });
    })
  );

  app.get(
    "/api/assessment-academic/reports/provisional-merit-list/:batchId/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return institutionRequiredResponse(res, req);
      const batchId = Number(req.params.batchId || 0);
      if (!batchId) return res.status(400).json({ error: "batchId required." });
      const report = await buildProvisionalMeritListReport(query, institutionId, batchId, {
        grade: String(req.query.grade || "").trim(),
        stream: String(req.query.stream || "").trim(),
        fresh: req.query.fresh === "1" || req.query.fresh === "true",
        is_final: req.query.final === "1" || req.query.final === "true",
        persist_serial: true,
        ip: aaClientIp(req),
        user: {
          id: req.user?.id,
          full_name: req.user?.full_name || req.user?.name,
          username: req.user?.username,
          role: req.user?.role
        }
      });
      if (report?.error) {
        return res.status(report.status || 500).json({
          error: report.error,
          message: report.message || report.error,
          pending: report.pending,
          rev: REV
        });
      }
      const filename = `provisional-merit-${String(report.meta?.batch || batchId).replace(/[^\w.-]+/g, "_")}`;
      await sendProvisionalMeritListPdf(res, report, filename, { engine: req.query.engine || "html" });
    })
  );
}

module.exports = { mountAssessmentAcademicRoutes, REV };
