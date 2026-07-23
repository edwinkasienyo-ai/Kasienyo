"use strict";

const { ROLES } = require("../src/config/constants");
const { purgeAllDemoData } = require("../src/services/purgeAllDemoDataService");
const { listDemoEntities, deleteAllDemoEntities } = require("../src/services/demoDataService");

function isSuperSystemDeveloperRole(role) {
  return String(role || "").toUpperCase() === ROLES.SUPER_SYSTEM_DEVELOPER;
}

function mountSystemDemoDataRoutes(app, deps) {
  const { auth, asyncHandler, enforceRole, auditLog } = deps;

  app.get(
    "/api/system/demo-data",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      if (!isSuperSystemDeveloperRole(req.user.role)) {
        return res.status(403).json({ error: "Demo registry is restricted to Super System Developer." });
      }
      const rows = await listDemoEntities();
      res.json({ rows, count: rows.length, demos_disabled: true });
    })
  );

  app.get(
    "/api/system/demo-data/index",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const rows = await listDemoEntities();
      res.json({ rows, count: rows.length });
    })
  );

  app.post(
    "/api/system/demo-data/seed",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      return res.status(410).json({
        error: "System-wide demo seeding is disabled. Register real institution data instead."
      });
    })
  );

  app.delete(
    "/api/system/demo-data",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const summary = await purgeAllDemoData({
        institution_id: Number(req.body?.institution_id || req.query?.institution_id || 0) || null
      });
      await auditLog(req.user, "DEMO_DATA_PURGED", "system", null, summary);
      res.json({ message: "All demo data purged.", summary });
    })
  );

  app.post(
    "/api/system/demo-data/purge-all",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const summary = await purgeAllDemoData();
      await auditLog(req.user, "DEMO_DATA_PURGED", "system", null, summary);
      res.json({ message: "All demo data purged.", summary });
    })
  );

  app.delete(
    "/api/system/demo-data/registry",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const deleted = await deleteAllDemoEntities();
      await auditLog(req.user, "DEMO_REGISTRY_CLEARED", "system", null, deleted);
      res.json({ message: "Demo registry cleared.", deleted });
    })
  );
}

module.exports = { mountSystemDemoDataRoutes };
