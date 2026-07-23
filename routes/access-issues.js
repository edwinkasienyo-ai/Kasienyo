"use strict";

function mountAccessIssuesRoutes(app, deps) {
  const {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforceRole,
    MODULE_KEYS,
    ROLES,
    query,
    normalizeRole,
    isAnySystemDeveloperRole,
    canManageAcrossInstitutions
  } = deps;

  const { listAccessIssues } = require("../src/services/accessIssuesService");

  app.get(
    "/api/system/access-issues",
    auth,
    enforceModuleAccess(MODULE_KEYS.SECURITY_AUDIT),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION
    ]),
    asyncHandler(async (req, res) => {
      const payload = await listAccessIssues(
        {
          query,
          normalizeRole,
          isAnySystemDeveloperRole,
          canManageAcrossInstitutions
        },
        req
      );
      res.json(payload);
    })
  );
}

module.exports = { mountAccessIssuesRoutes };
