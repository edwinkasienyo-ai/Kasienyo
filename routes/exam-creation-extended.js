/**
 * IMIS Exam Phase 3 — Creation extended routes (Rev 306)
 */
const crypto = require("crypto");
const { ensureExamPhaseTables } = require("../src/services/examPhaseTablesService");
const creationSvc = require("../src/services/examCreationProductionService");
const { getSession } = require("../src/services/examPlanningSessionService");
const { requireExamRole } = require("../src/utils/examRouteRoleGuard");

const REV = "rev306";

function requireRole(req, res, minLevel) {
  return requireExamRole(req, res, minLevel, REV);
}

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

async function nextSerial(query, institutionId, grade) {
  const year = new Date().getFullYear();
  const gradeCode = clean(grade).replace(/\s+/g, "").slice(0, 6).toUpperCase() || "G7";
  let seq = 1;
  try {
    const rows = await query(
      `SELECT COUNT(*) AS c FROM exam_papers WHERE institution_id=? AND serial_number LIKE ?`,
      [institutionId, `EX-${year}-${gradeCode}-%`]
    );
    seq = Number(rows[0]?.c || 0) + 1;
  } catch (_) { /* first paper */ }
  return `EX-${year}-${gradeCode}-${String(seq).padStart(4, "0")}`;
}

function mountExamCreationExtendedRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);

  app.get("/api/exam-engine/creation/sessions", ...guard, asyncHandler(async (req, res) => {
    if (!requireRole(req, res, "view")) return;
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const rows = await query(
      `SELECT id, session_name, examination_name, academic_year, term, status, grades_json, streams_json, learning_areas_json
       FROM exam_sessions WHERE institution_id=? AND LOWER(status) IN ('approved','published','active') ORDER BY created_at DESC LIMIT 100`,
      [institutionId]
    ).catch(() => []);
    res.json({ items: rows, rev: REV });
  }));

  app.get("/api/exam-engine/creation/sessions/:id/context", ...guard, asyncHandler(async (req, res) => {
    if (!requireRole(req, res, "view")) return;
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const sessionId = Number(req.params.id);
    const inherited = await creationSvc.inheritSessionContext(query, institutionId, sessionId);
    if (inherited.error) return res.status(inherited.status || 404).json({ error: inherited.error, rev: REV });
    res.json({ ...inherited, rev: REV });
  }));

  app.get("/api/exam-engine/assessment-factory", ...guard, asyncHandler(async (req, res) => {
    if (!requireRole(req, res, "view")) return;
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const sessionId = Number(req.query.session_id || 0) || null;
    const items = await creationSvc.listAssessmentFactory(query, institutionId, sessionId);
    const kpis = await creationSvc.getFactoryKpis(query, institutionId, sessionId);
    res.json({ items, kpis, rev: REV });
  }));

  app.post("/api/exam-engine/assessment-factory", ...guard, asyncHandler(async (req, res) => {
    if (!requireRole(req, res, "moderate")) return;
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const result = await creationSvc.upsertAssessmentFactory(query, institutionId, req.body || {}, req.user?.id);
    if (result.error) return res.status(result.status || 400).json({ error: result.error, rev: REV });
    res.status(201).json({ ...result, rev: REV });
  }));

  app.post("/api/exam-engine/creation/generate", ...guard, asyncHandler(async (req, res) => {
    if (!requireRole(req, res, "moderate")) return;
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const result = await creationSvc.generateExamination(query, institutionId, req.body || {}, req.user?.id);
    if (result.error) return res.status(result.status || 400).json({ error: result.error, blockers: result.blockers, rev: REV });
    if (auditLog) await auditLog(req.user, "EXAM_GENERATED", "generated_examinations", result.id, { serial: result.serial_number });
    res.status(201).json({ ...result, rev: REV });
  }));

  app.post("/api/exam-engine/creation/:id/publish", ...guard, asyncHandler(async (req, res) => {
    if (!requireRole(req, res, "approve")) return;
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const result = await creationSvc.publishExamination(query, institutionId, Number(req.params.id), req.body || {}, req.user?.role);
    if (result.error) return res.status(result.status || 400).json({ error: result.error, rev: REV });
    res.json({ ...result, rev: REV });
  }));

  app.get("/api/exam-engine/creation/gate", ...guard, asyncHandler(async (req, res) => {
    if (!requireRole(req, res, "view")) return;
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const sessionId = Number(req.query.session_id || 0);
    const blueprintId = Number(req.query.blueprint_id || 0);
    const gate = await creationSvc.checkGenerationGate(query, institutionId, sessionId, blueprintId);
    res.json({ ...gate, rev: REV });
  }));

  app.get("/api/exam-engine/blueprints", ...guard, asyncHandler(async (req, res) => {
    if (!requireRole(req, res, "view")) return;
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [{ id: 1, title: "G7 Maths End Term", grade: "Grade 7", learning_area: "Mathematics", status: "draft" }];
    let items = demo;
    if (institutionId) {
      try {
        const rows = await query(`SELECT * FROM exam_blueprints WHERE institution_id=? ORDER BY created_at DESC LIMIT 100`, [institutionId]);
        if (rows.length) items = rows;
      } catch (_) { /* demo */ }
    }
    res.json({ items, rev: REV });
  }));

  app.post("/api/exam-engine/blueprints", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const b = req.body || {};
    const mix = b.cognitive_mix_json || {};
    const result = await query(
      `INSERT INTO exam_blueprints (institution_id, title, grade, learning_area, cognitive_mix_json, status, created_by) VALUES (?,?,?,?,?,?,?)`,
      [institutionId, clean(b.title), clean(b.grade), clean(b.learning_area), JSON.stringify(mix), clean(b.status) || "draft", req.user?.id || null]
    );
    res.status(201).json({ id: result.insertId });
  }));

  app.post("/api/exam-engine/blueprints/:id/validate", ...guard, asyncHandler(async (req, res) => {
    if (!requireRole(req, res, "view")) return;
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const id = Number(req.params.id);
    const sessionId = Number(req.body?.session_id || req.query?.session_id || 0) || null;
    const result = await creationSvc.validateBlueprint(query, institutionId, id, sessionId);
    res.json({ ...result, message: result.valid ? "Blueprint valid." : "Blueprint validation failed.", rev: REV });
  }));

  app.get("/api/exam-engine/marking-schemes", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [{ id: 1, title: "G7 Maths Scheme", status: "draft" }];
    let items = demo;
    if (institutionId) {
      try {
        const rows = await query(`SELECT * FROM marking_schemes WHERE institution_id=? LIMIT 100`, [institutionId]);
        if (rows.length) items = rows;
      } catch (_) { /* demo */ }
    }
    res.json({ items, rev: REV });
  }));

  app.post("/api/exam-engine/bulk-generation", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const b = req.body || {};
    const result = await query(
      `INSERT INTO bulk_generation_jobs (institution_id, job_type, status, config_json, created_by) VALUES (?,?,?,?,?)`,
      [institutionId, clean(b.job_type) || "exam_papers", "queued", JSON.stringify(b.config || {}), req.user?.id || null]
    );
    res.status(202).json({ job_id: result.insertId, status: "queued" });
  }));

  app.get("/api/exam-engine/papers/serial/:serial", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const serial = clean(req.params.serial);
    const rows = await query(
      `SELECT id, serial_number, title, grade, learning_area, watermark, security_level, current_version FROM exam_papers WHERE institution_id=? AND serial_number=? LIMIT 1`,
      [institutionId, serial]
    ).catch(() => []);
    if (!rows[0]) {
      return res.json({ serial, title: "Demo Paper", grade: "Grade 7", demo: true, rev: REV });
    }
    res.json(rows[0]);
  }));

  app.post("/api/exam-engine/papers/:id/qr", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const paperId = Number(req.params.id);
    let paper = null;
    try {
      const rows = await query(`SELECT * FROM exam_papers WHERE id=? AND institution_id=? LIMIT 1`, [paperId, institutionId]);
      paper = rows[0];
    } catch (_) { /* demo */ }

    let serial = paper?.serial_number;
    if (!serial && institutionId) {
      serial = await nextSerial(query, institutionId, req.body?.grade || paper?.grade);
      if (paper) {
        await query(`UPDATE exam_papers SET serial_number=? WHERE id=?`, [serial, paperId]);
      }
    }
    serial = serial || `EX-${new Date().getFullYear()}-G7-0001`;
    const payload = {
      type: "IMIS_EXAM_QR_V1",
      paper_id: paperId,
      serial,
      institution_id: institutionId,
      watermark: clean(req.body?.watermark) || paper?.watermark || "DRAFT"
    };
    const qrData = Buffer.from(JSON.stringify(payload)).toString("base64url");
    res.json({
      paper_id: paperId,
      serial_number: serial,
      qr_payload: qrData,
      qr_url: `/api/exam-engine/papers/serial/${encodeURIComponent(serial)}`,
      watermark: payload.watermark,
      rev: REV
    });
  }));

  app.post("/api/exam-engine/papers", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const b = req.body || {};
    const serial = b.serial_number || (institutionId ? await nextSerial(query, institutionId, b.grade) : `EX-${new Date().getFullYear()}-G7-0001`);
    const result = await query(
      `INSERT INTO exam_papers (institution_id, blueprint_id, serial_number, title, grade, learning_area, watermark, security_level, content_json, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [institutionId, b.blueprint_id || null, serial, clean(b.title) || "Untitled Paper", clean(b.grade), clean(b.learning_area), clean(b.watermark) || "DRAFT", clean(b.security_level) || "DRAFT", b.content_json ? JSON.stringify(b.content_json) : null, req.user?.id || null]
    );
    await query(
      `INSERT INTO exam_paper_versions (institution_id, paper_id, version_number, content_json, created_by) VALUES (?,?,1,?,?)`,
      [institutionId, result.insertId, b.content_json ? JSON.stringify(b.content_json) : null, req.user?.id || null]
    ).catch(() => {});
    if (auditLog) await auditLog(req.user, "EXAM_PAPER_CREATE", "exam_papers", result.insertId, { serial });
    res.status(201).json({ id: result.insertId, serial_number: serial });
  }));

  app.get("/api/exam-engine/papers/:id/versions", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const paperId = Number(req.params.id);
    let versions = [{ version_number: 1, diff_summary: "Initial draft", created_at: new Date().toISOString() }];
    try {
      const rows = await query(
        `SELECT version_number, diff_summary, created_at FROM exam_paper_versions WHERE institution_id=? AND paper_id=? ORDER BY version_number`,
        [institutionId, paperId]
      );
      if (rows.length) versions = rows;
    } catch (_) { /* demo */ }
    res.json({ paper_id: paperId, versions, rev: REV });
  }));
}

module.exports = { mountExamCreationExtendedRoutes, REV };
