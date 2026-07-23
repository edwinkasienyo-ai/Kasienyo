/**
 * IMIS Lesson Coverage Engine — planned/conducted/missed/makeup tracking (rev253).
 */
const REV = "rev253";

function toNum(v) {
  return Number(v || 0);
}

async function tableExists(query, table) {
  try {
    const [rows] = await query(
      `SELECT 1 FROM information_schema.tables
       WHERE table_schema = DATABASE() AND table_name = ? LIMIT 1`,
      [table]
    );
    return Boolean(rows?.length);
  } catch (_) {
    return false;
  }
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || req.query?.institution_id || 0) || null;
}

function mountLessonCoverageEngine(app, deps = {}) {
  const { auth, asyncHandler, query } = deps;
  if (!app || !auth || !query) return;

  const guard = [
    auth,
    deps.enforceModuleAccess?.(deps.MODULE_KEYS?.DASHBOARD),
    deps.enforcePermission?.(deps.PERMISSIONS?.VIEW)
  ].filter(Boolean);

  app.get(
    "/api/lesson-coverage/health",
    ...guard,
    asyncHandler(async (_req, res) => {
      const hasPlans = await tableExists(query, "lesson_plans");
      const hasRow = await tableExists(query, "records_of_work");
      res.json({ rev: REV, status: "ok", lesson_plans_table: hasPlans, records_of_work_table: hasRow });
    })
  );

  app.get(
    "/api/lesson-coverage/summary",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const instClause = institutionId ? "WHERE institution_id = ?" : "";
      const params = institutionId ? [institutionId] : [];

      let planned = 0;
      let approved = 0;
      let submitted = 0;
      let conducted = 0;
      let missed = 0;
      let makeup = 0;

      if (await tableExists(query, "lesson_plans")) {
        const planRows = await query(
          `SELECT
             COUNT(*) planned,
             SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) approved,
             SUM(CASE WHEN status IN ('submitted','pending') THEN 1 ELSE 0 END) submitted
           FROM lesson_plans ${instClause}`,
          params
        ).catch(() => []);
        const planRow = planRows[0] || { planned: 0, approved: 0, submitted: 0 };
        planned = toNum(planRow?.planned);
        approved = toNum(planRow?.approved);
        submitted = toNum(planRow?.submitted);
      }

      if (await tableExists(query, "records_of_work")) {
        const rowStatsRows = await query(
          `SELECT
             SUM(CASE WHEN status IN ('completed','conducted','done') THEN 1 ELSE 0 END) conducted,
             SUM(CASE WHEN status IN ('missed','not_conducted') THEN 1 ELSE 0 END) missed,
             SUM(CASE WHEN status IN ('makeup','make_up','remedial') THEN 1 ELSE 0 END) makeup
           FROM records_of_work ${instClause}`,
          params
        ).catch(() => []);
        const rowStats = rowStatsRows[0] || { conducted: 0, missed: 0, makeup: 0 };
        conducted = toNum(rowStats?.conducted);
        missed = toNum(rowStats?.missed);
        makeup = toNum(rowStats?.makeup);
      }

      const coveragePct = planned
        ? Math.round((Math.max(approved, conducted) / planned) * 1000) / 10
        : approved
          ? 100
          : 0;

      res.json({
        rev: REV,
        institution_id: institutionId,
        planned,
        submitted,
        approved,
        conducted,
        missed,
        makeup,
        completed: conducted + makeup,
        coverage_pct: coveragePct,
        trend: coveragePct >= 80 ? "stable" : "needs_attention"
      });
    })
  );

  app.get(
    "/api/lesson-coverage/trends",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const weeks = Math.min(12, Math.max(4, Number(req.query.weeks || 8)));

      if (!(await tableExists(query, "records_of_work"))) {
        return res.json({ rev: REV, labels: [], planned: [], conducted: [], message: "Records of work table not available." });
      }

      const instClause = institutionId ? "AND institution_id = ?" : "";
      const params = institutionId ? [institutionId] : [];
      const [rows] = await query(
        `SELECT YEARWEEK(recorded_at, 1) yw,
                COUNT(*) planned,
                SUM(CASE WHEN status IN ('completed','conducted','done','makeup','make_up') THEN 1 ELSE 0 END) conducted
         FROM records_of_work
         WHERE recorded_at >= DATE_SUB(CURDATE(), INTERVAL ? WEEK) ${instClause}
         GROUP BY yw
         ORDER BY yw ASC`,
        [weeks, ...params]
      ).catch(() => [[]]);

      const labels = (rows || []).map((r) => `W${String(r.yw).slice(-2)}`);
      res.json({
        rev: REV,
        institution_id: institutionId,
        labels,
        planned: (rows || []).map((r) => toNum(r.planned)),
        conducted: (rows || []).map((r) => toNum(r.conducted))
      });
    })
  );
}

module.exports = { mountLessonCoverageEngine, REV };
