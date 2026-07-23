/**
 * IMIS Attendance Intelligence Engine — summaries, risk scores, predictions (rev253).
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

function mountAttendanceIntelligence(app, deps = {}) {
  const { auth, asyncHandler, query } = deps;
  if (!app || !auth || !query) return;

  const guard = [
    auth,
    deps.enforceModuleAccess?.(deps.MODULE_KEYS?.DASHBOARD),
    deps.enforcePermission?.(deps.PERMISSIONS?.VIEW)
  ].filter(Boolean);

  app.get(
    "/api/attendance-intelligence/health",
    ...guard,
    asyncHandler(async (_req, res) => {
      const hasTable = await tableExists(query, "attendance_records");
      res.json({ rev: REV, status: "ok", attendance_table: hasTable });
    })
  );

  app.get(
    "/api/attendance-intelligence/summary",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const type = String(req.query.type || "learner").trim();
      const days = Math.min(90, Math.max(7, Number(req.query.days || 30)));

      if (!(await tableExists(query, "attendance_records"))) {
        return res.json({
          rev: REV,
          type,
          institution_id: institutionId,
          message: "Attendance records table not available.",
          present: 0,
          absent: 0,
          rate_pct: 0,
          risk_score: 0
        });
      }

      const instClause = institutionId ? "AND institution_id = ?" : "";
      const params = institutionId ? [institutionId] : [];
      const attType = type === "teacher" ? "Teacher" : type === "staff" ? "Staff" : "Learner";

      const [[totals], [recent]] = await Promise.all([
        query(
          `SELECT
             SUM(CASE WHEN status IN ('Present','PRESENT') THEN 1 ELSE 0 END) present,
             SUM(CASE WHEN status IN ('Absent','ABSENT') THEN 1 ELSE 0 END) absent,
             COUNT(*) total
           FROM attendance_records
           WHERE attendance_type = ? ${instClause}`,
          [attType, ...params]
        ).catch(() => [[{ present: 0, absent: 0, total: 0 }]]),
        query(
          `SELECT
             SUM(CASE WHEN status IN ('Present','PRESENT') THEN 1 ELSE 0 END) present,
             COUNT(*) total
           FROM attendance_records
           WHERE attendance_type = ? AND recorded_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) ${instClause}`,
          [attType, days, ...params]
        ).catch(() => [[{ present: 0, total: 0 }]])
      ]);

      const present = toNum(totals?.present);
      const absent = toNum(totals?.absent);
      const total = toNum(totals?.total);
      const recentTotal = toNum(recent?.total);
      const recentPresent = toNum(recent?.present);
      const ratePct = recentTotal ? Math.round((recentPresent / recentTotal) * 1000) / 10 : 0;
      const riskScore = ratePct < 75 ? Math.min(100, Math.round(100 - ratePct)) : Math.max(0, Math.round((100 - ratePct) / 2));

      res.json({
        rev: REV,
        type: attType.toLowerCase(),
        institution_id: institutionId,
        days,
        present,
        absent,
        total_records: total,
        rate_pct: ratePct,
        risk_score: riskScore,
        prediction: ratePct < 80 ? "Elevated absence risk — review daily register" : "Stable attendance pattern"
      });
    })
  );

  app.get(
    "/api/attendance-intelligence/risk",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!(await tableExists(query, "attendance_records"))) {
        return res.json({ rev: REV, risks: [], message: "No attendance data source." });
      }
      const instClause = institutionId ? "AND ar.institution_id = ?" : "";
      const params = institutionId ? [institutionId] : [];
      const [rows] = await query(
        `SELECT l.id learner_id,
                CONCAT(COALESCE(l.first_name,''), ' ', COALESCE(l.last_name,'')) name,
                l.grade,
                ROUND(100 * SUM(ar.status IN ('Present','PRESENT')) / NULLIF(COUNT(*),0), 1) rate
         FROM attendance_records ar
         INNER JOIN learners l ON l.id = ar.learner_id
         WHERE ar.attendance_type = 'Learner'
           AND ar.recorded_at >= DATE_SUB(CURDATE(), INTERVAL 14 DAY)
           ${instClause}
         GROUP BY l.id, l.first_name, l.last_name, l.grade
         HAVING rate < 75
         ORDER BY rate ASC
         LIMIT 25`,
        params
      ).catch(() => [[]]);

      const risks = (rows || []).map((r) => ({
        learner_id: r.learner_id,
        name: r.name,
        grade: r.grade,
        attendance_rate_pct: toNum(r.rate),
        severity: toNum(r.rate) < 60 ? "high" : "medium"
      }));

      res.json({ rev: REV, institution_id: institutionId, risks, total: risks.length });
    })
  );
}

module.exports = { mountAttendanceIntelligence, REV };
