/**
 * IMIS Exam Phase 3 — Results processing routes (Rev 300)
 */
const { ensureExamPhaseTables } = require("../src/services/examPhaseTablesService");

const REV = "rev300";
const COMMENT_SEQUENCE = ["teacher", "hod", "principal"];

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

async function getCommentSteps(query, institutionId, batchId, learnerId) {
  try {
    return await query(
      `SELECT step_role, status, comment_text, created_at FROM report_card_comments WHERE institution_id=? AND batch_id=? AND learner_id=? ORDER BY FIELD(step_role,'teacher','hod','principal')`,
      [institutionId, batchId, learnerId]
    );
  } catch (_) {
    return [];
  }
}

function nextCommentRole(steps) {
  const done = new Set(steps.filter((s) => s.status === "approved").map((s) => s.step_role));
  for (const role of COMMENT_SEQUENCE) {
    if (!done.has(role)) return role;
  }
  return null;
}

function mountExamResultsRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);

  app.get("/api/exam-engine/results/batches", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [{ id: 1, batch_code: "BATCH-T2-G7", grade: "Grade 7", term: "Term 2", status: "processing" }];
    let items = demo;
    if (institutionId) {
      try {
        const rows = await query(`SELECT * FROM results_batches WHERE institution_id=? ORDER BY created_at DESC LIMIT 50`, [institutionId]);
        if (rows.length) items = rows;
      } catch (_) { /* demo */ }
    }
    res.json({ items, rev: REV });
  }));

  app.post("/api/exam-engine/results/process/:batchId", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const batchId = clean(req.params.batchId);
    let marks = [];
    try {
      marks = await query(`SELECT marks, cbc_band, grade FROM exam_marks WHERE institution_id=? AND batch_id=?`, [institutionId, batchId]);
    } catch (_) { /* demo */ }
    const demoMarks = marks.length ? marks : [{ marks: 72 }, { marks: 85 }, { marks: 61 }, { marks: 78 }];
    const total = demoMarks.reduce((s, m) => s + Number(m.marks || 0), 0);
    const mean = demoMarks.length ? total / demoMarks.length : 0;
    const rankings = demoMarks
      .map((m, i) => ({ learner_id: i + 1, total_marks: Number(m.marks || 0), mean_pct: Number(m.marks || 0) }))
      .sort((a, b) => b.total_marks - a.total_marks)
      .map((r, i) => ({ ...r, rank_position: i + 1 }));

    if (institutionId) {
      for (const r of rankings) {
        await query(
          `INSERT INTO exam_rankings (institution_id, batch_id, learner_id, rank_position, total_marks, mean_pct, scope) VALUES (?,?,?,?,?,?,?)
           ON DUPLICATE KEY UPDATE rank_position=VALUES(rank_position), total_marks=VALUES(total_marks)`,
          [institutionId, batchId, r.learner_id, r.rank_position, r.total_marks, r.mean_pct, "class"]
        ).catch(() => {});
      }
      await query(`UPDATE results_batches SET status='processed' WHERE institution_id=? AND batch_code=?`, [institutionId, batchId]).catch(() => {});
    }

    res.json({
      batch_id: batchId,
      mean_score: Math.round(mean * 10) / 10,
      subject_mean: mean,
      stream_mean: mean,
      grade_mean: mean,
      institution_mean: mean,
      department_mean: mean,
      rankings,
      rev: REV
    });
  }));

  app.post("/api/exam-engine/results/validate/:batchId", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const batchId = clean(req.params.batchId);
    let marks = [];
    try {
      marks = await query(`SELECT * FROM exam_marks WHERE institution_id=? AND batch_id=?`, [institutionId, batchId]);
    } catch (_) { /* demo */ }
    const errors = [];
    if (!marks.length) errors.push({ code: "MISSING_MARKS", message: "No marks found for batch — release blocked." });
    marks.forEach((m, i) => {
      if (m.marks == null) errors.push({ row: i + 1, code: "NULL_MARK", message: "Missing mark value" });
    });
    const status = errors.length ? "failed" : "passed";
    if (institutionId) {
      await query(
        `INSERT INTO data_validation_runs (institution_id, batch_id, run_type, status, error_count, errors_json, run_by) VALUES (?,?,?,?,?,?,?)`,
        [institutionId, batchId, "pre_release", status, errors.length, JSON.stringify(errors), req.user?.id || null]
      ).catch(() => {});
    }
    res.json({ batch_id: batchId, status, errors, release_blocked: errors.length > 0, rev: REV });
  }));

  app.get("/api/exam-engine/results/rankings/:batchId", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const batchId = clean(req.params.batchId);
    let rankings = [{ rank_position: 1, learner_id: 1, total_marks: 425, mean_pct: 85 }];
    try {
      const rows = await query(`SELECT * FROM exam_rankings WHERE institution_id=? AND batch_id=? ORDER BY rank_position`, [institutionId, batchId]);
      if (rows.length) rankings = rows;
    } catch (_) { /* demo */ }
    res.json({ batch_id: batchId, rankings, rev: REV });
  }));

  app.get("/api/exam-engine/results/merit/:batchId", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const batchId = clean(req.params.batchId);
    res.json({
      batch_id: batchId,
      format: "A4",
      branding: "School logo + header",
      top_learners: [
        { rank: 1, name: "Amina Wanjiku", mean: 92.4 },
        { rank: 2, name: "Brian Otieno", mean: 89.1 }
      ],
      rev: REV
    });
  }));

  app.post("/api/exam-engine/results/promotion/:batchId", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const batchId = clean(req.params.batchId);
    const principalApproved = Boolean(req.body?.principal_approved);
    if (!principalApproved) {
      return res.status(403).json({ error: "Promotion requires Principal gate approval." });
    }
    res.json({ batch_id: batchId, promoted: req.body?.learners || [], status: "approved", rev: REV });
  }));

  app.get("/api/exam-engine/results/comments/:batchId/:learnerId", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const batchId = clean(req.params.batchId);
    const learnerId = Number(req.params.learnerId);
    const steps = institutionId ? await getCommentSteps(query, institutionId, batchId, learnerId) : [];
    res.json({ batch_id: batchId, learner_id: learnerId, sequence: COMMENT_SEQUENCE, steps, next_role: nextCommentRole(steps), rev: REV });
  }));

  app.post("/api/exam-engine/results/comments/:batchId/:learnerId/:role", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const batchId = clean(req.params.batchId);
    const learnerId = Number(req.params.learnerId);
    const role = clean(req.params.role).toLowerCase();
    if (!COMMENT_SEQUENCE.includes(role)) return res.status(400).json({ error: "Invalid comment role." });

    const steps = await getCommentSteps(query, institutionId, batchId, learnerId);
    const allowed = nextCommentRole(steps);
    if (allowed !== role) {
      return res.status(409).json({
        error: `Comment sequence violation. Expected '${allowed}' but received '${role}'. Sequence: ${COMMENT_SEQUENCE.join(" → ")}`
      });
    }

    await query(
      `INSERT INTO report_card_comments (institution_id, batch_id, learner_id, step_role, comment_text, status, author_user_id) VALUES (?,?,?,?,?,?,?)`,
      [institutionId, batchId, learnerId, role, clean(req.body?.comment_text), clean(req.body?.status) || "approved", req.user?.id || null]
    );
    res.json({ message: `${role} comment saved.`, next_role: nextCommentRole([...steps, { step_role: role, status: "approved" }]) });
  }));
}

module.exports = { mountExamResultsRoutes, REV, COMMENT_SEQUENCE };
