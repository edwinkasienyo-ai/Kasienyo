"use strict";

const { buildSystemHealthScore } = require("../src/services/systemHealthScoreService");
const redisService = require("../src/services/redisService");

const ADMIN_ROLES = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "SYSTEM_DEVELOPER",
  "NATIONAL_ADMIN",
  "SUPER_ADMIN"
]);

function mountEnterpriseHealthRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, normalizeRole } = deps;
  if (!app || !auth || !asyncHandler) return;

  const adminGuard = [
    auth,
    (req, res, next) => {
      const role = normalizeRole ? normalizeRole(req.user?.role) : String(req.user?.role || "").toUpperCase();
      if (!ADMIN_ROLES.has(role)) {
        return res.status(403).json({ error: "Forbidden" });
      }
      next();
    }
  ];

  app.get(
    "/api/metrics",
    asyncHandler(async (_req, res) => {
      const redis = await redisService.getHealth();
      const mem = process.memoryUsage();
      const lines = [
        "# HELP imis_process_rss_bytes Resident set size",
        "# TYPE imis_process_rss_bytes gauge",
        `imis_process_rss_bytes ${mem.rss}`,
        "# HELP imis_redis_available Redis availability",
        "# TYPE imis_redis_available gauge",
        `imis_redis_available ${redis.available ? 1 : 0}`,
        "# HELP imis_uptime_seconds Process uptime",
        "# TYPE imis_uptime_seconds gauge",
        `imis_uptime_seconds ${Math.floor(process.uptime())}`
      ];
      res.set("Content-Type", "text/plain; version=0.0.4");
      res.send(`${lines.join("\n")}\n`);
    })
  );

  app.get(
    "/api/enterprise/health-score",
    ...adminGuard,
    asyncHandler(async (_req, res) => {
      const report = await buildSystemHealthScore(query);
      res.json(report);
    })
  );
}

module.exports = { mountEnterpriseHealthRoutes };
