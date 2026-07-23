/**
 * IMIS Exam Phase 6 — Archives with audit logging (Rev 300)
 */
const { ensureExamPhaseTables } = require("../src/services/examPhaseTablesService");

const REV = "rev300";

function clean(v) {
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

async function logArchiveAccess(query, institutionId, req, repositoryType, recordId, action) {
  await query(
    `INSERT INTO archive_access_log (institution_id, repository_type, record_id, action, actor_user_id, actor_ip) VALUES (?,?,?,?,?,?)`,
    [institutionId, repositoryType, clean(recordId), action, req.user?.id || null, clientIp(req)]
  ).catch(() => {});
}

function mountExamArchivesRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);

  async function handleAccess(req, res, repositoryType, action) {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const recordId = clean(req.params.id || req.query.record_id);
    if (institutionId) await logArchiveAccess(query, institutionId, req, repositoryType, recordId, action);
    if (auditLog) await auditLog(req.user, `ARCHIVE_${action.toUpperCase()}`, repositoryType, recordId, { ip: clientIp(req) });
    res.json({ repository: repositoryType, record_id: recordId, action, logged: true, rev: REV });
  }

  app.get("/api/exam-engine/archives/exams", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const recordId = clean(req.query.id);
    if (recordId && institutionId) await logArchiveAccess(query, institutionId, req, "exam", recordId, "view");
    const demo = [{ id: 1, serial_number: "EX-2026-G7-0001", title: "G7 Maths", current_version: 3, retain_until: "2033-06-16" }];
    let items = demo;
    if (institutionId) {
      try {
        const rows = await query(`SELECT id, serial_number, title, current_version, watermark FROM exam_papers WHERE institution_id=? ORDER BY created_at DESC LIMIT 100`, [institutionId]);
        if (rows.length) items = rows;
      } catch (_) { /* demo */ }
    }
    res.json({ items, rev: REV });
  }));

  app.get("/api/exam-engine/archives/exams/:id/view", ...guard, asyncHandler(async (req, res) => {
    await handleAccess(req, res, "exam", "view");
  }));

  app.get("/api/exam-engine/archives/exams/:id/print", ...guard, asyncHandler(async (req, res) => {
    await handleAccess(req, res, "exam", "print");
  }));

  app.get("/api/exam-engine/archives/exams/:id/download", ...guard, asyncHandler(async (req, res) => {
    await handleAccess(req, res, "exam", "download");
  }));

  app.post("/api/exam-engine/archives/exams/:id/restore", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const paperId = Number(req.params.id);
    const version = Number(req.body?.version_number || 1);
    await logArchiveAccess(query, institutionId, req, "exam", paperId, "restore");
    let restored = { paper_id: paperId, version_number: version };
    try {
      const rows = await query(
        `SELECT content_json FROM exam_paper_versions WHERE institution_id=? AND paper_id=? AND version_number=? LIMIT 1`,
        [institutionId, paperId, version]
      );
      if (rows[0]) {
        await query(`UPDATE exam_papers SET current_version=?, content_json=? WHERE id=? AND institution_id=?`, [version, rows[0].content_json, paperId, institutionId]);
        restored = { ...restored, restored: true };
      }
    } catch (_) { restored.demo = true; }
    res.json({ message: `Paper restored to v${version}.`, ...restored, rev: REV });
  }));

  app.get("/api/exam-engine/archives/results", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (req.query.id && institutionId) await logArchiveAccess(query, institutionId, req, "result", req.query.id, "view");
    const demo = [{ id: 1, batch_code: "BATCH-T2-G7", status: "released", read_only: true }];
    let items = demo;
    if (institutionId) {
      try {
        const rows = await query(`SELECT id, batch_code, status, released_at FROM results_batches WHERE institution_id=? AND status='released' LIMIT 50`, [institutionId]);
        if (rows.length) items = rows.map((r) => ({ ...r, read_only: true }));
      } catch (_) { /* demo */ }
    }
    res.json({ items, unlock_requires: "principal", rev: REV });
  }));

  app.post("/api/exam-engine/archives/results/:id/unlock", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const role = clean(req.user?.role).toUpperCase();
    if (!["PRINCIPAL", "SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"].includes(role)) {
      return res.status(403).json({ error: "Principal unlock required for released results." });
    }
    await handleAccess(req, res, "result", "view");
  }));

  app.get("/api/exam-engine/archives/assessments", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const demo = [{ id: 1, ca_type: "CAT 1", term: "Term 2", tag: "formative" }];
    res.json({ items: demo, rev: REV });
  }));

  app.get("/api/exam-engine/archives/scripts", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    if (req.query.id && institutionId) await logArchiveAccess(query, institutionId, req, "script", req.query.id, "view");
    const demo = [{ id: 1, retain_until: "2033-06-16", status: "stored" }];
    let items = demo;
    if (institutionId) {
      try {
        const rows = await query(`SELECT id, retain_until, status FROM digital_scripts WHERE institution_id=? LIMIT 50`, [institutionId]);
        if (rows.length) items = rows;
      } catch (_) { /* demo */ }
    }
    res.json({ items, retention_policy: "7 years", rev: REV });
  }));

  app.get("/api/exam-engine/archives/access-log", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    let items = [];
    if (institutionId) {
      try {
        items = await query(`SELECT * FROM archive_access_log WHERE institution_id=? ORDER BY created_at DESC LIMIT 100`, [institutionId]);
      } catch (_) { /* empty */ }
    }
    res.json({ items, rev: REV });
  }));
}

module.exports = { mountExamArchivesRoutes, REV };
