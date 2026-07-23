/**
 * Academic curriculum engine — acad_curric_master + KICD cascade (rev252).
 */
const REV = "rev252";

function mountAcademicCurriculumEngine(app, deps = {}) {
  const { auth, asyncHandler, query } = deps;
  if (!app || !auth) return;

  const guard = [
    auth,
    deps.enforceModuleAccess?.(deps.MODULE_KEYS?.CBC_CURRICULUM_EDITOR),
    deps.enforcePermission?.(deps.PERMISSIONS?.VIEW)
  ].filter(Boolean);

  const writeGuard = [
    auth,
    deps.enforceModuleAccess?.(deps.MODULE_KEYS?.CBC_CURRICULUM_EDITOR),
    deps.enforcePermission?.(deps.PERMISSIONS?.CREATE)
  ].filter(Boolean);

  async function resolveInstitution(req) {
    if (deps.resolvePlatformServiceInstitutionScope) {
      return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
    }
    return Number(req.user?.institution_id || req.query?.institution_id || 0) || null;
  }

  async function tableReady() {
    if (!query) return false;
    try {
      const [rows] = await query(
        `SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'acad_curric_master' LIMIT 1`
      );
      return Boolean(rows?.length);
    } catch (_) {
      return false;
    }
  }

  app.get(
    "/api/academic-engine/curriculum/cascade",
    ...guard,
    asyncHandler(async (req, res) => {
      const grade = String(req.query.grade || "").trim();
      const la = String(req.query.learning_area || "").trim();
      const strand = String(req.query.strand || "").trim();
      const institutionId = await resolveInstitution(req);
      let dbRows = [];
      if (await tableReady() && institutionId) {
        let sql = `SELECT DISTINCT grade, learning_area, strand, sub_strand, status, coverage_pct FROM acad_curric_master WHERE institution_id = ?`;
        const params = [institutionId];
        if (grade) { sql += ` AND grade = ?`; params.push(grade); }
        if (la) { sql += ` AND learning_area = ?`; params.push(la); }
        if (strand) { sql += ` AND strand = ?`; params.push(strand); }
        const [rows] = await query(sql, params).catch(() => [[]]);
        dbRows = rows || [];
      }
      res.json({
        rev: REV,
        grade,
        learning_area: la,
        strand,
        institution_mapped: dbRows.length,
        mapped_rows: dbRows.slice(0, 100),
        kicd_endpoint: "/api/meta/lesson-plan-cascade",
        hint: "Use /api/meta/lesson-plan-cascade for KICD reference; POST /api/academic-engine/curriculum/map to persist."
      });
    })
  );

  app.get(
    "/api/academic-engine/curriculum/map",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope is required." });
      const grade = String(req.query.grade || "").trim();
      if (!(await tableReady())) {
        return res.json({ rev: REV, items: [], coverage_pct: 0, storage: "unavailable" });
      }
      let sql = `SELECT * FROM acad_curric_master WHERE institution_id = ?`;
      const params = [institutionId];
      if (grade) { sql += ` AND grade = ?`; params.push(grade); }
      sql += ` ORDER BY learning_area, strand, sub_strand`;
      const [rows] = await query(sql, params);
      const items = rows || [];
      const coverage = items.length ? Math.round(items.reduce((s, r) => s + Number(r.coverage_pct || 0), 0) / items.length) : 0;
      res.json({ rev: REV, items, total: items.length, coverage_pct: coverage, grade: grade || "all" });
    })
  );

  app.post(
    "/api/academic-engine/curriculum/map",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope is required." });
      if (!(await tableReady())) return res.status(503).json({ error: "acad_curric_master table not migrated." });
      const grade = String(req.body?.grade || "").trim();
      const learning_area = String(req.body?.learning_area || req.body?.learningArea || "").trim();
      const strand = String(req.body?.strand || "").trim() || null;
      const sub_strand = String(req.body?.sub_strand || req.body?.subStrand || "").trim() || null;
      if (!grade || !learning_area) return res.status(400).json({ error: "grade and learning_area required." });
      const status = String(req.body?.status || "Draft").trim();
      await query(
        `INSERT INTO acad_curric_master (institution_id, grade, learning_area, strand, sub_strand, status, coverage_pct)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [institutionId, grade, learning_area, strand, sub_strand, status, Number(req.body?.coverage_pct || 0)]
      );
      if (deps.publishModuleEvent) {
        await deps.publishModuleEvent(deps, institutionId, "curriculum-mapping", {
          action: "publish",
          toStatus: status,
          payload: { grade, learning_area, strand, sub_strand },
          actor: req.user?.id
        });
      }
      res.status(201).json({ ok: true, rev: REV, grade, learning_area, strand, sub_strand, status });
    })
  );

  app.get(
    "/api/academic-engine/curriculum/coverage",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope is required." });
      if (!(await tableReady())) return res.json({ rev: REV, heatmap: [], coverage_pct: 0 });
      const [rows] = await query(
        `SELECT grade, learning_area, AVG(coverage_pct) AS coverage, COUNT(*) AS nodes
         FROM acad_curric_master WHERE institution_id = ? GROUP BY grade, learning_area`,
        [institutionId]
      );
      const heatmap = (rows || []).map((r) => ({
        grade: r.grade,
        learning_area: r.learning_area,
        coverage: Math.round(Number(r.coverage || 0)),
        nodes: Number(r.nodes || 0)
      }));
      const avg = heatmap.length ? Math.round(heatmap.reduce((s, h) => s + h.coverage, 0) / heatmap.length) : 0;
      res.json({ rev: REV, heatmap, coverage_pct: avg });
    })
  );

  const curriculumModules = ["learning-areas", "strands", "sub-strands", "competencies", "values", "pcis", "curriculum-coverage", "curriculum-mapping", "curriculum-management"];
  curriculumModules.forEach((mod) => {
    app.get(`/api/academic-engine/${mod}/curriculum-sync`, ...guard, asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      const [mapData] = await Promise.all([
        query ? query(`SELECT COUNT(*) c FROM acad_curric_master WHERE institution_id = ?`, [institutionId]).catch(() => [[{ c: 0 }]]) : [[{ c: 0 }]]
      ]);
      res.json({
        rev: REV,
        module: mod,
        curric_nodes: mapData[0]?.[0]?.c || 0,
        sync: "acad_curric_master",
        cascade: "/api/academic-engine/curriculum/cascade"
      });
    }));
  });
}

module.exports = { mountAcademicCurriculumEngine, REV };
