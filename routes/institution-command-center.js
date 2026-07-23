"use strict";

const { buildInstitutionCommandCenter } = require("../src/services/institutionCommandCenterService");

const cache = new Map();
const CACHE_MS = 30000;

function mountInstitutionCommandCenterRoutes(app, deps = {}) {
  const { auth, asyncHandler, enforceModuleAccess, MODULE_KEYS, query, resolvePlatformServiceInstitutionScope } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth, enforceModuleAccess ? enforceModuleAccess(MODULE_KEYS.DASHBOARD) : null].filter(Boolean);

  app.get(
    "/api/dashboard/institution-command-center",
    ...guard,
    asyncHandler(async (req, res) => {
      let institutionId = Number(req.user?.institution_id || 0);
      if (resolvePlatformServiceInstitutionScope) {
        institutionId = await resolvePlatformServiceInstitutionScope(
          req.user,
          req.query?.institution_id || req.body?.institution_id
        );
      } else if (req.query?.institution_id) {
        institutionId = Number(req.query.institution_id) || institutionId;
      }
      if (!institutionId) {
        return res.json({ ok: false, error: "Institution scope required.", sections: {} });
      }

      const filters = {
        academic_year: req.query.academic_year || "",
        grade: req.query.grade || "",
        stream: req.query.stream || "",
        term: req.query.term || "",
        exam_type: req.query.exam_type || ""
      };

      const cacheKey = `${institutionId}|${JSON.stringify(filters)}`;
      const hit = cache.get(cacheKey);
      if (hit && hit.expires > Date.now()) {
        res.setHeader("X-IMIS-Cache", "HIT");
        return res.json(hit.data);
      }

      const data = await buildInstitutionCommandCenter(query, institutionId, filters);
      cache.set(cacheKey, { data, expires: Date.now() + CACHE_MS });
      res.setHeader("X-IMIS-Cache", "MISS");
      res.json(data);
    })
  );
}

module.exports = { mountInstitutionCommandCenterRoutes };
