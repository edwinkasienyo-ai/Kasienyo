"use strict";

const portalAccess = require("../src/services/portalModuleAccessService");

function mountPortalAccess(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, ROLES, query } = deps;
  if (!app || !auth) return;

  const authorRoles = [
    ROLES?.SUPER_SYSTEM_DEVELOPER,
    ROLES?.HEAD_OF_INSTITUTION,
    ROLES?.DEPUTY_HEAD_OF_INSTITUTION
  ].filter(Boolean);

  app.get(
    "/api/portal-access/grantable-modules",
    auth,
    asyncHandler(async (_req, res) => {
      res.json({ modules: await portalAccess.listGrantableModules() });
    })
  );

  app.get(
    "/api/portal-access/my-grants",
    auth,
    asyncHandler(async (req, res) => {
      const grants = await portalAccess.listGrantsForUser(
        req.user?.id,
        req.user?.institution_id || null
      );
      res.json({ grants });
    })
  );

  app.get(
    "/api/portal-access/user/:userId",
    auth,
    enforceRole?.(authorRoles),
    asyncHandler(async (req, res) => {
      const userId = Number(req.params.userId || 0);
      const institutionId = Number(req.query?.institution_id || req.user?.institution_id || 0) || null;
      const grants = await portalAccess.listGrantsForUser(userId, institutionId);
      res.json({ grants, grantable_modules: await portalAccess.listGrantableModules() });
    })
  );

  app.post(
    "/api/portal-access/grant",
    auth,
    enforceRole?.(authorRoles),
    asyncHandler(async (req, res) => {
      const userId = Number(req.body?.user_id || 0);
      const institutionId = Number(req.body?.institution_id || req.user?.institution_id || 0);
      const moduleKey = String(req.body?.module_key || "").trim();
      const confirmBold = String(req.body?.confirm_read_only || "").trim().toUpperCase();
      if (!userId || !institutionId || !moduleKey) {
        return res.status(400).json({ error: "user_id, institution_id, and module_key are required." });
      }
      if (confirmBold !== "YES") {
        return res.status(400).json({
          error: "Type YES in confirm_read_only to grant read-only access to a parent/guardian or learner."
        });
      }
      const targetRows = await query(
        `SELECT id, role, institution_id FROM users WHERE id = ? LIMIT 1`,
        [userId]
      );
      const target = targetRows[0];
      if (!target) return res.status(404).json({ error: "User not found." });
      if (!portalAccess.isPortalRestrictedRole(target.role)) {
        return res.status(400).json({ error: "Extended access applies to Parent/Guardian/Learner accounts only." });
      }
      const grant = await portalAccess.grantModuleAccess({
        institutionId,
        userId,
        moduleKey,
        readOnly: true,
        grantedBy: req.user
      });
      res.json({ message: "Read-only module access granted.", grant });
    })
  );

  app.post(
    "/api/portal-access/revoke",
    auth,
    enforceRole?.(authorRoles),
    asyncHandler(async (req, res) => {
      const userId = Number(req.body?.user_id || 0);
      const institutionId = Number(req.body?.institution_id || req.user?.institution_id || 0);
      const moduleKey = String(req.body?.module_key || "").trim();
      if (!userId || !institutionId || !moduleKey) {
        return res.status(400).json({ error: "user_id, institution_id, and module_key are required." });
      }
      await portalAccess.revokeModuleAccess({ institutionId, userId, moduleKey });
      res.json({ message: "Module access revoked." });
    })
  );
}

module.exports = { mountPortalAccess };
