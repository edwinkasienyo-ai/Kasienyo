/**
 * IMIS Exam Phase 4 — CBC assessment routes (Rev 300)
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

function validateBandOverlap(bands) {
  const sorted = [...bands].sort((a, b) => Number(a.min) - Number(b.min));
  for (let i = 0; i < sorted.length - 1; i += 1) {
    if (Number(sorted[i].max) >= Number(sorted[i + 1].min)) {
      return { valid: false, error: `Bands overlap: ${sorted[i].code} max (${sorted[i].max}) >= ${sorted[i + 1].code} min (${sorted[i + 1].min})` };
    }
  }
  return { valid: true };
}

function mountExamCbcRoutes(app, deps = {}) {
  const { auth, asyncHandler, query } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);

  app.get("/api/exam-engine/cbc/competencies", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [
      { learner_id: 1, learner_name: "Amina W.", competency_code: "NUM-001", band: "ME" },
      { learner_id: 2, learner_name: "Brian O.", competency_code: "NUM-001", band: "EE" }
    ];
    let items = demo;
    if (institutionId) {
      try {
        const rows = await query(`SELECT * FROM competency_assessments WHERE institution_id=? LIMIT 200`, [institutionId]);
        if (rows.length) items = rows;
      } catch (_) { /* demo */ }
    }
    res.json({ items, bands: ["EE", "ME", "AE", "BE", "EM"], rev: REV });
  }));

  app.get("/api/exam-engine/cbc/evidence", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [{ id: 1, evidence_type: "pdf", description: "Project portfolio", competency_code: "CRE-002" }];
    let items = demo;
    if (institutionId) {
      try {
        const rows = await query(`SELECT * FROM competency_evidence WHERE institution_id=? LIMIT 100`, [institutionId]);
        if (rows.length) items = rows;
      } catch (_) { /* demo */ }
    }
    res.json({ items, rev: REV });
  }));

  app.post("/api/exam-engine/cbc/evidence", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const b = req.body || {};
    const result = await query(
      `INSERT INTO competency_evidence (institution_id, learner_id, competency_code, evidence_type, file_path, description, retain_until) VALUES (?,?,?,?,?,?,?)`,
      [institutionId, b.learner_id || null, clean(b.competency_code), clean(b.evidence_type) || "text", clean(b.file_path), clean(b.description), b.retain_until || null]
    );
    res.status(201).json({ id: result.insertId });
  }));

  app.get("/api/exam-engine/cbc/portfolios", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [{ id: 1, artifact_title: "Science project", term: "Term 2" }];
    let items = demo;
    if (institutionId) {
      try {
        const rows = await query(`SELECT * FROM learner_portfolios WHERE institution_id=? LIMIT 100`, [institutionId]);
        if (rows.length) items = rows;
      } catch (_) { /* demo */ }
    }
    res.json({ items, rev: REV });
  }));

  app.get("/api/exam-engine/cbc/continuous", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const demo = [
      { ca_type: "CAT 1", weight_pct: 10 },
      { ca_type: "CAT 2", weight_pct: 10 },
      { ca_type: "Project", weight_pct: 20 },
      { ca_type: "End Term", weight_pct: 60 }
    ];
    let items = demo;
    if (institutionId) {
      try {
        const rows = await query(`SELECT * FROM continuous_assessments WHERE institution_id=?`, [institutionId]);
        if (rows.length) items = rows;
      } catch (_) { /* demo */ }
    }
    const total = items.reduce((s, i) => s + Number(i.weight_pct || 0), 0);
    res.json({ items, weight_total: total, valid: Math.abs(total - 100) < 0.01, rev: REV });
  }));

  app.post("/api/exam-engine/cbc/continuous", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const weights = Array.isArray(req.body?.weights) ? req.body.weights : [];
    const total = weights.reduce((s, w) => s + Number(w.weight_pct || 0), 0);
    if (Math.abs(total - 100) > 0.01) {
      return res.status(400).json({ error: "CA weights must sum to 100%.", total });
    }
    for (const w of weights) {
      await query(
        `INSERT INTO continuous_assessments (institution_id, ca_type, weight_pct, term, grade, learning_area) VALUES (?,?,?,?,?,?)`,
        [institutionId, clean(w.ca_type), Number(w.weight_pct), clean(w.term), clean(w.grade), clean(w.learning_area)]
      );
    }
    res.json({ message: "CA weights saved.", total });
  }));

  app.post("/api/exam-engine/cbc/bands/validate", ...guard, asyncHandler(async (req, res) => {
    const bands = Array.isArray(req.body?.bands) ? req.body.bands : [];
    const check = validateBandOverlap(bands);
    if (!check.valid) return res.status(400).json(check);
    res.json({ valid: true, message: "CBC bands do not overlap." });
  }));

  app.get("/api/exam-engine/cbc/progression/:learnerId", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const learnerId = Number(req.params.learnerId);
    res.json({
      learner_id: learnerId,
      terms: [
        { term: "Term 1", EE: 20, ME: 45, AE: 25, BE: 8, EM: 2 },
        { term: "Term 2", EE: 22, ME: 44, AE: 24, BE: 8, EM: 2 }
      ],
      rev: REV
    });
  }));
}

module.exports = { mountExamCbcRoutes, REV, validateBandOverlap };
