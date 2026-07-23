/**
 * IMIS Exam Phase 2 — Marking pipeline routes (Rev 300)
 * Tier 1.1: legacy write paths retired — all marks/moderation/verification writes
 * delegate to examWorkflowPipelineService (exam_marks_records authoritative).
 */
const { ensureExamPhaseTables } = require("../src/services/examPhaseTablesService");
const wfSvc = require("../src/services/examWorkflowPipelineService");

const REV = "rev300-tier1";
const MODERATION_SEQUENCE = ["teacher", "hod", "deputy", "principal"];
const LEGACY_WRITE_RETIRED = {
  error: "Legacy exam-marking write path retired (Tier 1). Use /api/exam-engine/workflow endpoints.",
  workflow_base: "/api/exam-engine/workflow",
  rev: REV
};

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

async function getModerationSteps(query, institutionId, batchId) {
  try {
    const modRows = await query(
      `SELECT processed_by, processed_at, status FROM exam_moderation_batches
       WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
      [institutionId, batchId]
    );
    if (modRows.length && modRows[0].status === "processed") {
      return [{ step_role: "workflow", step_order: 1, action: "processed", created_at: modRows[0].processed_at }];
    }
    return await query(
      `SELECT step_role, step_order, action, created_at FROM mark_moderation_log
       WHERE institution_id=? AND batch_id=? ORDER BY step_order`,
      [institutionId, batchId]
    );
  } catch (_) {
    return [];
  }
}

function nextAllowedRole(completedSteps) {
  const done = new Set(completedSteps.map((s) => s.step_role));
  for (const role of MODERATION_SEQUENCE) {
    if (!done.has(role)) return role;
  }
  return null;
}

function mountExamMarkingRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);

  app.get(
    "/api/exam-engine/attendance",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const demo = [
        { id: 1, learner_name: "Amina W.", admission_number: "LRN2024001", attendance_status: "present" },
        { id: 2, learner_name: "Brian O.", admission_number: "LRN2024002", attendance_status: "absent" }
      ];
      let items = demo;
      if (institutionId) {
        try {
          const rows = await query(
            `SELECT a.*, r.learner_name, r.admission_number FROM exam_attendance_sessions a
             LEFT JOIN exam_registrations r ON r.id = a.registration_id
             WHERE a.institution_id = ? LIMIT 200`,
            [institutionId]
          );
          if (rows.length) items = rows;
        } catch (_) { /* demo fallback */ }
      }
      res.json({ items, rev: REV });
    })
  );

  app.post(
    "/api/exam-engine/attendance",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const b = req.body || {};
      const result = await query(
        `INSERT INTO exam_attendance_sessions (institution_id, session_id, registration_id, attendance_status, marked_by, notes)
         VALUES (?,?,?,?,?,?)`,
        [institutionId, Number(b.session_id), b.registration_id || null, clean(b.attendance_status) || "present", req.user?.id || null, clean(b.notes)]
      );
      res.status(201).json({ id: result.insertId });
    })
  );

  app.post(
    "/api/exam-engine/marks/bulk-upload",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      const errors = [];
      const valid = [];
      rows.forEach((row, idx) => {
        if (!row.admission_number) errors.push({ row: idx + 1, field: "admission_number", message: "Missing admission number" });
        else if (row.marks == null || Number.isNaN(Number(row.marks))) errors.push({ row: idx + 1, field: "marks", message: "Invalid marks" });
        else valid.push(row);
      });

      if (!req.body?.commit || errors.length || !institutionId) {
        return res.json({
          valid_count: valid.length,
          errors,
          committed: false,
          legacy_retired: true,
          redirect: "/api/exam-engine/workflow/marks/bulk",
          rev: REV
        });
      }

      const batchId = Number(req.body.batch_id || 0);
      if (!batchId) {
        return res.status(400).json({ error: "batch_id required.", ...LEGACY_WRITE_RETIRED });
      }

      const admList = [...new Set(valid.map((r) => clean(r.admission_number)).filter(Boolean))];
      const learnerRows = admList.length
        ? await query(
          `SELECT l.id AS learner_id, l.admission_number, l.grade, l.stream
           FROM learners l
           WHERE l.institution_id=? AND l.admission_number IN (${admList.map(() => "?").join(",")})`,
          [institutionId, ...admList]
        ).catch(() => [])
        : [];
      const byAdm = new Map(learnerRows.map((r) => [clean(r.admission_number), r]));

      const items = [];
      valid.forEach((row, idx) => {
        const learner = byAdm.get(clean(row.admission_number));
        if (!learner) {
          errors.push({ row: idx + 1, field: "admission_number", message: "Learner not found." });
          return;
        }
        items.push({
          batch_id: batchId,
          learner_id: learner.learner_id,
          grade: learner.grade,
          stream: learner.stream,
          learning_area: clean(row.subject),
          marks: Number(row.marks)
        });
      });

      if (errors.length) {
        return res.json({ valid_count: valid.length, errors, committed: false, rev: REV });
      }

      const result = await wfSvc.saveMarksBulk(
        query,
        institutionId,
        { batch_id: batchId, items, idempotency_key: req.body?.idempotency_key },
        req.user?.id,
        req.user?.role,
        { ip: req.ip, userAgent: req.headers["user-agent"], idempotencyKey: req.body?.idempotency_key }
      );
      if (result?.error) return res.status(result.status || 400).json({ ...result, rev: REV });
      res.json({
        valid_count: valid.length,
        errors: result.errors || [],
        committed: true,
        saved: result.saved,
        redirected_to: "exam_marks_records",
        rev: REV
      });
    })
  );

  app.post(
    "/api/exam-engine/marks/paste",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const text = clean(req.body?.text);
      const lines = text.split(/\n/).filter(Boolean);
      const parsed = lines.map((line, i) => {
        const parts = line.split(/\t|,|;/);
        return { row: i + 1, admission_number: parts[0]?.trim(), marks: parts[1]?.trim(), subject: parts[2]?.trim() };
      });
      const errors = parsed.filter((p) => !p.admission_number || !p.marks).map((p) => ({ row: p.row, message: "Invalid row" }));
      res.json({ parsed, errors, rev: REV });
    })
  );

  app.get(
    "/api/exam-engine/marks/moderation/:batchId",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = clean(req.params.batchId);
      const steps = institutionId ? await getModerationSteps(query, institutionId, batchId) : [];
      res.json({ batch_id: batchId, sequence: MODERATION_SEQUENCE, completed: steps, next_role: nextAllowedRole(steps), rev: REV });
    })
  );

  app.post(
    "/api/exam-engine/marks/moderation/:batchId/:role",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const batchId = Number(req.params.batchId || 0);
      const result = await wfSvc.processModeration(query, institutionId, batchId, {}, req.user?.id);
      if (result?.error) return res.status(result.status || 400).json({ ...result, ...LEGACY_WRITE_RETIRED });
      res.json({
        message: "Moderation processed via workflow pipeline (legacy mark_moderation_log write retired).",
        batch_id: batchId,
        redirect: `/api/exam-engine/workflow/moderation/${batchId}/process`,
        ...result,
        rev: REV
      });
    })
  );

  app.get(
    "/api/exam-engine/marks/verification/:batchId",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = clean(req.params.batchId);
      let verifications = [];
      if (institutionId) {
        try {
          verifications = await query(
            `SELECT * FROM exam_verification_records WHERE institution_id=? AND batch_id=?`,
            [institutionId, batchId]
          );
          if (!verifications.length) {
            verifications = await query(
              `SELECT * FROM mark_verification WHERE institution_id=? AND batch_id=?`,
              [institutionId, batchId]
            );
          }
        } catch (_) { /* empty */ }
      }
      const moderation = institutionId ? await getModerationSteps(query, institutionId, batchId) : [];
      const principalDone = moderation.some((s) => s.step_role === "principal" || s.step_role === "workflow");
      res.json({ batch_id: batchId, verifications, release_blocked: !principalDone, rev: REV });
    })
  );

  app.post(
    "/api/exam-engine/marks/verification/:batchId",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureExamPhaseTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const batchId = Number(req.params.batchId || 0);
      const moderation = await getModerationSteps(query, institutionId, batchId);
      if (!moderation.some((s) => s.step_role === "principal" || s.step_role === "workflow")) {
        return res.status(403).json({
          error: "Verification blocked until moderation is processed in the workflow pipeline.",
          redirect: `/api/exam-engine/workflow/moderation/${batchId}/process`
        });
      }
      const result = await wfSvc.verifyBatch(query, institutionId, batchId, req.user?.id);
      res.json({
        message: "Verification signed via workflow pipeline (legacy mark_verification write retired).",
        batch_id: batchId,
        redirect: `/api/exam-engine/workflow/verification/${batchId}`,
        ...result,
        rev: REV
      });
    })
  );
}

module.exports = { mountExamMarkingRoutes, REV, MODERATION_SEQUENCE };
