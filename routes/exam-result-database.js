"use strict";

const REV = "rev548-v1";
const OFFICIAL_RESULT_BATCHES = new Set([
  "26-27-01-ET-ALL-001",
  "26-27-02-HS-9-001",
  "26-27-02-MT-ALL-001"
]);
const DB_API = "/api/exam-engine/result-database";
const { ensureExamPhaseTables } = require("../src/services/examPhaseTablesService");
const { generate: generateMeritList } = require("../src/services/meritListService");

function clean(v) {
  return String(v ?? "").trim();
}

function parseJson(raw, fallback = {}) {
  if (!raw) return fallback;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}

async function resolveInstitutionId(deps, req) {
  if (deps.resolveTenantInstitutionId) {
    return deps.resolveTenantInstitutionId(req);
  }
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(
      req.user,
      req.query?.institution_id || req.body?.institution_id
    );
  }
  return Number(req.user?.institution_id || 0) || null;
}

async function assertScope(deps, req, institutionId) {
  if (!institutionId) return { error: "Institution scope is required.", status: 400 };
  if (deps.assertInstitutionScopeAccess) {
    const scopeError = await deps.assertInstitutionScopeAccess(
      req,
      institutionId,
      "You can only access exam results within your institution."
    );
    if (scopeError) return { error: scopeError.error, status: scopeError.status };
  }
  return { institutionId };
}

async function loadInstitutionName(query, institutionId) {
  try {
    const rows = await query(
      `SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`,
      [institutionId]
    );
    return rows[0]?.institution_name || "Institution";
  } catch (_) {
    return "Institution";
  }
}

function summarizeMeritList(listJson = {}) {
  const entries = Array.isArray(listJson.entries) ? listJson.entries : [];
  const means = entries.map((e) => Number(e.mean || 0)).filter((v) => Number.isFinite(v) && v > 0);
  const classMean = means.length
    ? Math.round((means.reduce((a, b) => a + b, 0) / means.length) * 10) / 10
    : Number(listJson.class_means ? Object.values(listJson.class_means)[0] : 0) || null;
  return { learner_count: entries.length, class_mean: classMean };
}

async function buildMeritReportForItem(query, institutionId, item, user, ip) {
  const grade = item.grade && item.grade !== "All" ? item.grade : "";
  return generateMeritList(query, institutionId, {
    level: grade ? "grade" : "institution",
    grade: grade || null,
    stream: null,
    section: "general"
  }, {
    batch_number: item.batch_number || "",
    exam_type: item.exam_session || "End Term",
    term: item.term || "Term 1",
    academic_year: item.academic_year || "2026/2027",
    grade,
    institution_view: true,
    ip: ip || "",
    user: {
      full_name: user?.full_name || user?.name,
      username: user?.username,
      role: user?.role
    }
  });
}

function buildMeritPrintHtml(report) {
  const { renderMeritReportHtml } = require("../src/services/meritReportHtmlRenderer");
  return renderMeritReportHtml(report);
}

async function listResultDatabase(query, institutionId) {
  const rows = await query(
    `SELECT id, batch_id, merit_list_id, batch_number, academic_year, term, exam_session, grade,
            learner_count, class_mean, synced_at, updated_at
     FROM exam_result_database
     WHERE institution_id = ?
     ORDER BY synced_at DESC
     LIMIT 300`,
    [institutionId]
  ).catch(() => []);
  const mapped = rows.map((row) => ({
    id: String(row.id),
    source: "result_database",
    batch_id: Number(row.batch_id),
    merit_list_id: Number(row.merit_list_id || 0),
    batch_number: row.batch_number,
    title: `${row.exam_session || "Exam"} — ${row.term || ""} ${row.academic_year || ""}`.trim(),
    academic_year: row.academic_year,
    term: row.term,
    exam_session: row.exam_session,
    grade: row.grade,
    learner_count: Number(row.learner_count || 0),
    class_mean: row.class_mean != null ? Number(row.class_mean) : null,
    merit_generated_at: row.synced_at || row.updated_at,
    status: "ready"
  }));
  const byBatch = new Map();
  mapped.forEach((item) => {
    const bn = String(item.batch_number || "").trim();
    if (!bn) return;
    const prev = byBatch.get(bn);
    if (!prev || new Date(item.merit_generated_at) > new Date(prev.merit_generated_at)) {
      byBatch.set(bn, item);
    }
  });
  const official = [...byBatch.values()].filter((item) => OFFICIAL_RESULT_BATCHES.has(String(item.batch_number || "").trim()));
  const pool = official.length ? official : [...byBatch.values()];
  return pool.sort(
    (a, b) => new Date(b.merit_generated_at) - new Date(a.merit_generated_at)
  );
}

async function loadResultItem(query, institutionId, rawId) {
  const raw = clean(rawId);
  let rows = [];
  const numericId = Number(raw || 0);
  if (numericId) {
    rows = await query(
      `SELECT * FROM exam_result_database WHERE institution_id = ? AND id = ? LIMIT 1`,
      [institutionId, numericId]
    );
  }
  if (!rows.length && raw) {
    rows = await query(
      `SELECT * FROM exam_result_database
       WHERE institution_id = ? AND batch_number = ?
       ORDER BY synced_at DESC LIMIT 1`,
      [institutionId, raw]
    );
  }
  if (!rows.length) return null;
  const row = rows[0];
  const listJson = parseJson(row.list_json, {});
  return {
    id: String(row.id),
    source: "result_database",
    batch_id: Number(row.batch_id),
    merit_list_id: Number(row.merit_list_id || 0),
    batch_number: row.batch_number,
    title: `${row.exam_session || "Exam"} — ${row.term || ""} ${row.academic_year || ""}`.trim(),
    academic_year: row.academic_year,
    term: row.term,
    exam_session: row.exam_session,
    grade: row.grade,
    learner_count: Number(row.learner_count || 0),
    class_mean: row.class_mean != null ? Number(row.class_mean) : null,
    merit_generated_at: row.synced_at || row.updated_at,
    list_json: listJson,
    status: "ready"
  };
}

function mountExamResultDatabaseRoutes(app, deps = {}) {
  const { auth, asyncHandler, enforceModuleAccess, enforceAnyModuleAccess, MODULE_KEYS, query } = deps;
  if (!app || !auth || !query) return;

  const moduleKeys = [
    MODULE_KEYS?.ACADEMIC_EXAMS,
    MODULE_KEYS?.ACADEMIC_MARKS,
    MODULE_KEYS?.CBC_CURRICULUM_EDITOR
  ].filter(Boolean);
  const guard = [
    auth,
    enforceAnyModuleAccess
      ? enforceAnyModuleAccess(moduleKeys)
      : (enforceModuleAccess ? enforceModuleAccess(MODULE_KEYS?.ACADEMIC_EXAMS || MODULE_KEYS?.CBC_CURRICULUM_EDITOR) : null)
  ].filter(Boolean);

  app.get(
    `${DB_API}/health`,
    asyncHandler(async (_req, res) => {
      res.json({ ok: true, rev: REV, api: DB_API, mounted: true });
    })
  );

  app.get(
    DB_API,
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitutionId(deps, req);
      const scoped = await assertScope(deps, req, institutionId);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });

      const year = clean(req.query?.academic_year || "");
      const term = clean(req.query?.term || "");
      const grade = clean(req.query?.grade || "");
      const q = clean(req.query?.q || "").toLowerCase();

      let items = await listResultDatabase(query, scoped.institutionId);
      if (year) items = items.filter((it) => String(it.academic_year || "") === year);
      if (term) items = items.filter((it) => String(it.term || "") === term);
      if (grade) items = items.filter((it) => String(it.grade || "").toLowerCase().includes(grade.toLowerCase()));
      if (q) {
        items = items.filter((it) =>
          [it.title, it.batch_number, it.exam_session, it.grade].some((v) => String(v || "").toLowerCase().includes(q))
        );
      }

      const institutionName = await loadInstitutionName(query, scoped.institutionId);
      res.json({ items, institution_name: institutionName, rev: REV });
    })
  );

  app.get(
    `${DB_API}/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitutionId(deps, req);
      const scoped = await assertScope(deps, req, institutionId);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const item = await loadResultItem(query, scoped.institutionId, req.params.id);
      if (!item) return res.status(404).json({ error: "Result record not found." });
      res.json({ item, rev: REV });
    })
  );

  app.get(
    `${DB_API}/:id/merit-report`,
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitutionId(deps, req);
      const scoped = await assertScope(deps, req, institutionId);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const item = await loadResultItem(query, scoped.institutionId, req.params.id);
      if (!item) return res.status(404).json({ error: "Result record not found." });
      const report = await buildMeritReportForItem(query, scoped.institutionId, item, req.user, req.ip);
      if (report.error) return res.status(report.status || 500).json({ error: report.error, pending: report.pending, rev: REV });
      res.json({ report, rev: REV });
    })
  );

  app.get(
    `${DB_API}/:id/download-pdf`,
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitutionId(deps, req);
      const scoped = await assertScope(deps, req, institutionId);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const item = await loadResultItem(query, scoped.institutionId, req.params.id);
      if (!item) return res.status(404).json({ error: "Result record not found." });
      const report = await buildMeritReportForItem(query, scoped.institutionId, item, req.user, req.ip);
      if (report.error) return res.status(report.status || 500).json({ error: report.error, pending: report.pending });
      const { sendMeritReportPdf } = require("../src/services/meritReportPdfService");
      const filename = `merit-report-${String(item.batch_number || item.id).replace(/[^\w.-]+/g, "_")}`;
      try {
        await sendMeritReportPdf(res, report, filename);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[result-database/download-pdf]", err);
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
    `${DB_API}/:id/download`,
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitutionId(deps, req);
      const scoped = await assertScope(deps, req, institutionId);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const item = await loadResultItem(query, scoped.institutionId, req.params.id);
      if (!item) return res.status(404).json({ error: "Result record not found." });
      const report = await buildMeritReportForItem(query, scoped.institutionId, item, req.user, req.ip);
      if (report.error) return res.status(report.status || 500).json({ error: report.error, pending: report.pending });
      const filename = `merit-report-${String(item.batch_number || item.id).replace(/[^\w.-]+/g, "_")}.json`;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.send(JSON.stringify({ report, batch_number: item.batch_number, title: item.title }, null, 2));
    })
  );

  app.get(
    `${DB_API}/:id/print`,
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitutionId(deps, req);
      const scoped = await assertScope(deps, req, institutionId);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const item = await loadResultItem(query, scoped.institutionId, req.params.id);
      if (!item) return res.status(404).json({ error: "Result record not found." });
      const report = await buildMeritReportForItem(query, scoped.institutionId, item, req.user, req.ip);
      if (report.error) return res.status(report.status || 500).json({ error: report.error, pending: report.pending });
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(buildMeritPrintHtml(report));
    })
  );
}

module.exports = { mountExamResultDatabaseRoutes, summarizeMeritList, DB_API };
