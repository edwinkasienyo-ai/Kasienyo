"use strict";

const { ROLES } = require("../src/config/constants");

const REV = "rev372";
const HUB_API = "/api/exam-engine/results-hub";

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

let hubTableReady = false;

async function ensureHubTable(query) {
  if (hubTableReady) return true;
  try {
    await query(
      `CREATE TABLE IF NOT EXISTS exam_results_hub_uploads (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        institution_id BIGINT UNSIGNED NOT NULL,
        title VARCHAR(255) NOT NULL,
        batch_number VARCHAR(80) DEFAULT NULL,
        academic_year VARCHAR(20) DEFAULT NULL,
        term VARCHAR(40) DEFAULT NULL,
        exam_session VARCHAR(80) DEFAULT NULL,
        grade VARCHAR(60) DEFAULT NULL,
        learner_count INT NOT NULL DEFAULT 0,
        class_mean DECIMAL(6,2) DEFAULT NULL,
        results_json JSON NOT NULL,
        uploaded_by BIGINT UNSIGNED DEFAULT NULL,
        uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_exam_results_hub_inst (institution_id, academic_year, term, grade)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    );
    hubTableReady = true;
    return true;
  } catch (_) {
    return false;
  }
}

function summarizeMeritList(listJson = {}) {
  const entries = Array.isArray(listJson.entries) ? listJson.entries : [];
  const means = entries.map((e) => Number(e.mean || 0)).filter((v) => Number.isFinite(v) && v > 0);
  const classMean = means.length
    ? Math.round((means.reduce((a, b) => a + b, 0) / means.length) * 10) / 10
    : Number(listJson.class_means ? Object.values(listJson.class_means)[0] : 0) || null;
  return {
    learner_count: entries.length,
    class_mean: classMean
  };
}

function buildPrintHtml(institutionName, item, listJson) {
  const entries = Array.isArray(listJson.entries) ? listJson.entries : [];
  const las = Array.isArray(listJson.learning_areas) ? listJson.learning_areas : [];
  const laHeads = las.map((la) => `<th>${la}</th>`).join("");
  const rows = entries
    .map((e) => {
      const scores = las.map((la) => `<td>${e.subject_scores?.[la] ?? "—"}</td>`).join("");
      return `<tr><td>${e.position ?? "—"}</td><td>${e.learner_name ?? "—"}</td><td>${e.grade ?? ""}</td><td>${e.stream ?? ""}</td>${scores}<td><strong>${e.total ?? "—"}</strong></td><td>${e.mean ?? "—"}</td></tr>`;
    })
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${item.title || "Exam Results"}</title>
    <style>body{font-family:Segoe UI,Arial,sans-serif;margin:24px;color:#1a1a1a}
    h1{font-size:1.25rem;margin:0 0 4px} .meta{color:#555;font-size:0.9rem;margin-bottom:16px}
    table{width:100%;border-collapse:collapse;font-size:0.85rem} th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}
    th{background:#f5e6b8}</style></head><body>
    <h1>${institutionName}</h1>
    <p class="meta"><strong>${item.title || "Exam Results"}</strong><br/>
    ${item.academic_year || ""} · ${item.term || ""} · ${item.exam_session || ""} · ${item.grade || ""}</p>
    <table><thead><tr><th>Pos</th><th>Learner</th><th>Grade</th><th>Stream</th>${laHeads}<th>Total</th><th>Mean</th></tr></thead>
    <tbody>${rows || "<tr><td colspan='7'>No merit entries.</td></tr>"}</tbody></table>
    <script>window.onload=function(){window.print();}</script></body></html>`;
}

async function listWorkflowResults(query, institutionId) {
  const rows = await query(
    `SELECT ml.id AS merit_id, ml.batch_id, ml.grade, ml.generated_at, ml.list_json,
            b.batch_number, b.academic_year, b.term, b.exam_session,
            vr.verified_at, vr.status AS verification_status
     FROM exam_merit_lists ml
     INNER JOIN exam_batch_numbers b
       ON b.id = ml.batch_id AND b.institution_id = ml.institution_id
     LEFT JOIN exam_verification_records vr
       ON vr.batch_id = ml.batch_id AND vr.institution_id = ml.institution_id
     WHERE ml.institution_id = ?
     ORDER BY ml.generated_at DESC
     LIMIT 200`,
    [institutionId]
  ).catch(() => []);

  const latestByBatch = new Map();
  rows.forEach((row) => {
    const batchId = Number(row.batch_id || 0);
    if (!batchId || latestByBatch.has(batchId)) return;
    const listJson = parseJson(row.list_json, {});
    const summary = summarizeMeritList(listJson);
    latestByBatch.set(batchId, {
      id: `workflow-${row.merit_id}`,
      source: "workflow",
      merit_id: Number(row.merit_id),
      batch_id: batchId,
      batch_number: row.batch_number,
      title: `${row.exam_session || "Exam"} — ${row.term || ""} ${row.academic_year || ""}`.trim(),
      academic_year: row.academic_year,
      term: row.term,
      exam_session: row.exam_session,
      grade: row.grade || listJson.entries?.[0]?.grade,
      learner_count: summary.learner_count,
      class_mean: summary.class_mean,
      verified_at: row.verified_at,
      merit_generated_at: row.generated_at,
      status: row.verification_status === "verified" ? "ready" : "verified_pending"
    });
  });
  return Array.from(latestByBatch.values());
}

async function listUploadedResults(query, institutionId) {
  await ensureHubTable(query);
  const rows = await query(
    `SELECT id, title, batch_number, academic_year, term, exam_session, grade,
            learner_count, class_mean, uploaded_at
     FROM exam_results_hub_uploads
     WHERE institution_id = ?
     ORDER BY uploaded_at DESC
     LIMIT 200`,
    [institutionId]
  ).catch(() => []);
  return rows.map((row) => ({
    id: `upload-${row.id}`,
    source: "historical_upload",
    upload_id: Number(row.id),
    batch_number: row.batch_number,
    title: row.title,
    academic_year: row.academic_year,
    term: row.term,
    exam_session: row.exam_session,
    grade: row.grade,
    learner_count: Number(row.learner_count || 0),
    class_mean: row.class_mean != null ? Number(row.class_mean) : null,
    merit_generated_at: row.uploaded_at,
    status: "uploaded"
  }));
}

async function loadHubItem(query, institutionId, rawId) {
  const id = clean(rawId);
  if (id.startsWith("upload-")) {
    await ensureHubTable(query);
    const uploadId = Number(id.replace("upload-", ""));
    const rows = await query(
      `SELECT * FROM exam_results_hub_uploads WHERE institution_id = ? AND id = ? LIMIT 1`,
      [institutionId, uploadId]
    );
    if (!rows.length) return null;
    const row = rows[0];
    return {
      id,
      source: "historical_upload",
      upload_id: uploadId,
      title: row.title,
      batch_number: row.batch_number,
      academic_year: row.academic_year,
      term: row.term,
      exam_session: row.exam_session,
      grade: row.grade,
      learner_count: Number(row.learner_count || 0),
      class_mean: row.class_mean != null ? Number(row.class_mean) : null,
      merit_generated_at: row.uploaded_at,
      list_json: parseJson(row.results_json, {}),
      status: "uploaded"
    };
  }

  const meritId = Number(String(id).replace(/^workflow-/, ""));
  if (!meritId) return null;
  const rows = await query(
    `SELECT ml.id AS merit_id, ml.batch_id, ml.grade, ml.generated_at, ml.list_json,
            b.batch_number, b.academic_year, b.term, b.exam_session,
            vr.verified_at, vr.status AS verification_status
     FROM exam_merit_lists ml
     INNER JOIN exam_batch_numbers b
       ON b.id = ml.batch_id AND b.institution_id = ml.institution_id
     LEFT JOIN exam_verification_records vr
       ON vr.batch_id = ml.batch_id AND vr.institution_id = ml.institution_id
     WHERE ml.institution_id = ? AND ml.id = ?
     LIMIT 1`,
    [institutionId, meritId]
  );
  if (!rows.length) return null;
  const row = rows[0];
  const listJson = parseJson(row.list_json, {});
  const summary = summarizeMeritList(listJson);
  return {
    id,
    source: "workflow",
    merit_id: meritId,
    batch_id: Number(row.batch_id),
    batch_number: row.batch_number,
    title: `${row.exam_session || "Exam"} — ${row.term || ""} ${row.academic_year || ""}`.trim(),
    academic_year: row.academic_year,
    term: row.term,
    exam_session: row.exam_session,
    grade: row.grade,
    learner_count: summary.learner_count,
    class_mean: summary.class_mean,
    verified_at: row.verified_at,
    merit_generated_at: row.generated_at,
    list_json: listJson,
    status: row.verification_status === "verified" ? "ready" : "verified_pending"
  };
}

function mountExamResultsHubRoutes(app, deps = {}) {
  const { auth, asyncHandler, enforceModuleAccess, enforceAnyModuleAccess, MODULE_KEYS, query, auditLog } = deps;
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
      : (enforceModuleAccess ? enforceModuleAccess(MODULE_KEYS.CBC_CURRICULUM_EDITOR) : null)
  ].filter(Boolean);

  app.get(
    HUB_API,
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitutionId(deps, req);
      const scoped = await assertScope(deps, req, institutionId);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });

      const year = clean(req.query?.academic_year || "");
      const term = clean(req.query?.term || "");
      const grade = clean(req.query?.grade || "");
      const q = clean(req.query?.q || "").toLowerCase();

      let items = [
        ...(await listWorkflowResults(query, scoped.institutionId)),
        ...(await listUploadedResults(query, scoped.institutionId))
      ];

      if (year) items = items.filter((row) => String(row.academic_year || "") === year);
      if (term) items = items.filter((row) => String(row.term || "") === term);
      if (grade) items = items.filter((row) => String(row.grade || "") === grade);
      if (q) {
        items = items.filter((row) =>
          [row.title, row.batch_number, row.exam_session, row.grade, row.term, row.academic_year]
            .map((v) => String(v || "").toLowerCase())
            .some((blob) => blob.includes(q))
        );
      }

      items.sort((a, b) => new Date(b.merit_generated_at || 0) - new Date(a.merit_generated_at || 0));

      const instRows = await query(
        `SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`,
        [scoped.institutionId]
      ).catch(() => []);
      res.json({
        items,
        institution_id: scoped.institutionId,
        institution_name: instRows[0]?.institution_name || "",
        rev: REV
      });
    })
  );

  app.get(
    `${HUB_API}/:id`,
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitutionId(deps, req);
      const scoped = await assertScope(deps, req, institutionId);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const item = await loadHubItem(query, scoped.institutionId, req.params.id);
      if (!item) return res.status(404).json({ error: "Exam result record not found in your institution." });
      res.json({ item, rev: REV });
    })
  );

  app.get(
    `${HUB_API}/:id/download`,
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitutionId(deps, req);
      const scoped = await assertScope(deps, req, institutionId);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const item = await loadHubItem(query, scoped.institutionId, req.params.id);
      if (!item) return res.status(404).json({ error: "Exam result record not found in your institution." });
      const filename = `${clean(item.batch_number || item.title || "exam-results").replace(/[^\w.-]+/g, "_")}.json`;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.send(JSON.stringify({ item, list_json: item.list_json }, null, 2));
    })
  );

  app.get(
    `${HUB_API}/:id/print`,
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitutionId(deps, req);
      const scoped = await assertScope(deps, req, institutionId);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const item = await loadHubItem(query, scoped.institutionId, req.params.id);
      if (!item) return res.status(404).json({ error: "Exam result record not found in your institution." });
      const instRows = await query(
        `SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`,
        [scoped.institutionId]
      ).catch(() => []);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(buildPrintHtml(instRows[0]?.institution_name || "Institution", item, item.list_json || {}));
    })
  );

  app.post(
    `${HUB_API}/upload`,
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitutionId(deps, req);
      const scoped = await assertScope(deps, req, institutionId);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      await ensureHubTable(query);

      const body = req.body && typeof req.body === "object" ? req.body : {};
      const listJson = body.merit_list || body.list_json || body.results || body;
      const entries = Array.isArray(listJson.entries) ? listJson.entries : [];
      if (!entries.length) {
        return res.status(400).json({
          error: "Upload requires merit_list.entries with at least one learner result row."
        });
      }

      const title =
        clean(body.title) ||
        `${clean(body.exam_session) || "End of Term Summative"} — ${clean(body.term) || "Term"} ${clean(body.academic_year) || ""}`.trim();
      const summary = summarizeMeritList(listJson);

      const result = await query(
        `INSERT INTO exam_results_hub_uploads
         (institution_id, title, batch_number, academic_year, term, exam_session, grade,
          learner_count, class_mean, results_json, uploaded_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [
          scoped.institutionId,
          title,
          clean(body.batch_number) || null,
          clean(body.academic_year) || null,
          clean(body.term) || null,
          clean(body.exam_session) || null,
          clean(body.grade) || entries[0]?.grade || null,
          summary.learner_count,
          summary.class_mean,
          JSON.stringify(listJson),
          req.user?.id || null
        ]
      );

      if (auditLog) {
        await auditLog(req.user, "EXAM_RESULTS_HUB_UPLOAD", "exam_results_hub_uploads", result.insertId, {
          institution_id: scoped.institutionId,
          title,
          academic_year: body.academic_year,
          term: body.term,
          grade: body.grade,
          learner_count: summary.learner_count
        });
      }

      res.status(201).json({
        message: "Previous exam results uploaded to your institution hub.",
        id: `upload-${result.insertId}`,
        upload_id: result.insertId,
        institution_id: scoped.institutionId,
        rev: REV
      });
    })
  );
}

module.exports = { mountExamResultsHubRoutes, REV, HUB_API };
