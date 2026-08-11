"use strict";

const moduleSuspensionService = require("../src/services/moduleSuspensionService");

const ADMIN_ROLES = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "SYSTEM_DEVELOPER",
  "SYSTEM_ADMINISTRATOR",
  "ADMIN",
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "ICT_MANAGER"
]);

function normalizeSuspensionRole(value) {
  const base = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[\s/\-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  const aliases = {
    HOI: "HEAD_OF_INSTITUTION",
    HOI2: "HEAD_OF_INSTITUTION_2",
    HOI_2: "HEAD_OF_INSTITUTION_2",
    PRINCIPAL: "HEAD_OF_INSTITUTION",
    PRINCIPAL_HOI2: "HEAD_OF_INSTITUTION_2",
    PRINCIPAL_HOI_2: "HEAD_OF_INSTITUTION_2",
    PRINCIPAL_HOI_2: "HEAD_OF_INSTITUTION_2"
  };
  return aliases[base] || base;
}

function isSuspensionAdminRole(role) {
  return ADMIN_ROLES.has(normalizeSuspensionRole(role));
}

function mountModuleSuspensionRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, enforceRole, resolvePlatformServiceInstitutionScope } = deps;
  if (!app || !auth) return;

  const adminGuard = [
    auth,
    enforceRole ? enforceRole([...ADMIN_ROLES]) : null
  ].filter(Boolean);

  async function resolveInstitution(req) {
    if (resolvePlatformServiceInstitutionScope) {
      return resolvePlatformServiceInstitutionScope(
        req.user,
        req.query?.institution_id || req.body?.institution_id
      );
    }
    return Number(req.user?.institution_id || req.query?.institution_id || 0) || null;
  }

  const handlerGet = asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    if (!institutionId) return res.status(400).json({ error: "institution_id is required." });
    const userId = Number(req.query?.user_id || req.user?.id || 0) || null;
    const adminView = String(req.query?.admin || "") === "1" && isSuspensionAdminRole(req.user?.role);
    if (adminView) {
      const [config, users, institutions] = await Promise.all([
        moduleSuspensionService.readConfig(institutionId),
        moduleSuspensionService.listInstitutionUsers(institutionId),
        moduleSuspensionService.listAllInstitutions()
      ]);
      return res.json({
        institution_id: institutionId,
        config,
        users,
        institutions,
        effective: moduleSuspensionService.mergeEffective(config, userId)
      });
    }
    const effective = await moduleSuspensionService.getEffectiveSuspension(institutionId, userId);
    res.json({
      institution_id: institutionId,
      user_id: userId,
      suspended: effective.suspended,
      hidden: effective.hidden
    });
  });

  const handlerPut = asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    if (!institutionId) return res.status(400).json({ error: "institution_id is required." });
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const saved = await moduleSuspensionService.saveSuspension(
      institutionId,
      {
        scope: body.scope || "institution",
        user_id: body.user_id,
        suspended: body.suspended || [],
        hidden: body.hidden || []
      },
      req.user?.id
    );
    const userId = Number(body.user_id || req.user?.id || 0) || null;
    res.json({
      message: "Module suspension settings saved.",
      config: saved,
      effective: moduleSuspensionService.mergeEffective(saved, userId)
    });
  });

  app.get("/api/module-suspension", auth, handlerGet);
  app.put("/api/module-suspension", ...adminGuard, handlerPut);
  app.get("/api/exam-engine/module-suspension", auth, handlerGet);
  app.put("/api/exam-engine/module-suspension", ...adminGuard, handlerPut);
}

module.exports = { mountModuleSuspensionRoutes };
