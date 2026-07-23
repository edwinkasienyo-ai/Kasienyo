/**
 * IMIS Exam Phase 4 — Analytics routes with snapshot caching (Rev 300)
 */
const crypto = require("crypto");
const { ensureExamPhaseTables } = require("../src/services/examPhaseTablesService");

const REV = "rev300";
const CACHE_TTL_MINUTES = 30;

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

function demoAnalytics(scope) {
  return {
    scope,
    mean_trend: [68.2, 70.1, 72.4, 74.0],
    grade_distribution: { A: 12, B: 28, C: 38, D: 16, E: 6 },
    cbc_bands: { EE: 16.6, ME: 45.2, AE: 23.7, BE: 11.4, EM: 4.0 },
    stream_comparison: { North: 74.2, South: 71.8, East: 69.5 },
    cached: false,
    demo: true
  };
}

async function getCachedSnapshot(query, institutionId, key) {
  try {
    const rows = await query(
      `SELECT payload_json, expires_at FROM analytics_snapshots WHERE institution_id=? AND snapshot_key=? AND (expires_at IS NULL OR expires_at > NOW()) LIMIT 1`,
      [institutionId, key]
    );
    if (rows[0]) {
      const payload = typeof rows[0].payload_json === "string" ? JSON.parse(rows[0].payload_json) : rows[0].payload_json;
      return { ...payload, cached: true };
    }
  } catch (_) { /* miss */ }
  return null;
}

async function setCachedSnapshot(query, institutionId, key, scope, payload) {
  const expires = new Date(Date.now() + CACHE_TTL_MINUTES * 60 * 1000);
  await query(
    `INSERT INTO analytics_snapshots (institution_id, snapshot_key, scope, payload_json, expires_at) VALUES (?,?,?,?,?)
     ON DUPLICATE KEY UPDATE payload_json=VALUES(payload_json), expires_at=VALUES(expires_at), created_at=NOW()`,
    [institutionId, key, scope, JSON.stringify(payload), expires]
  ).catch(() => {});
}

function mountExamAnalyticsRoutes(app, deps = {}) {
  const { auth, asyncHandler, query } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);

  const SCOPES = [
    "institutional", "department", "teacher", "learner", "cbc", "competency",
    "assessment-trends", "risk-prediction", "county", "national", "benchmarking", "overview"
  ];

  app.get("/api/exam-engine/analytics/:scope", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const scope = clean(req.params.scope) || "overview";
    const snapshotKey = `analytics:${scope}:${clean(req.query.term) || "all"}:${clean(req.query.grade) || "all"}`;

    if (institutionId) {
      const cached = await getCachedSnapshot(query, institutionId, snapshotKey);
      if (cached) return res.json({ ...cached, rev: REV });
    }

    const payload = demoAnalytics(scope);
    payload.generated_at = new Date().toISOString();

    if (institutionId) {
      await setCachedSnapshot(query, institutionId, snapshotKey, scope, payload);
    }

    res.json({ ...payload, rev: REV });
  }));

  app.post("/api/exam-engine/analytics/refresh/:scope", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const scope = clean(req.params.scope);
    const snapshotKey = `analytics:${scope}:refresh:${crypto.randomBytes(4).toString("hex")}`;
    const payload = demoAnalytics(scope);
    payload.refreshed = true;
    if (institutionId) await setCachedSnapshot(query, institutionId, `analytics:${scope}:all:all`, scope, payload);
    res.json({ message: "Analytics cache refreshed.", scope, rev: REV });
  }));

  app.get("/api/exam-engine/analytics", ...guard, asyncHandler(async (req, res) => {
    await ensureExamPhaseTables(query);
    res.json({ scopes: SCOPES, rev: REV });
  }));
}

module.exports = { mountExamAnalyticsRoutes, REV };
