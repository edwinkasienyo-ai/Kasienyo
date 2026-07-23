/**
 * IMIS Complete Module Verification — audit API (rev340).
 */
const { getInventory, getGaps, getHealth } = require("../src/services/imisModuleRegistry");

function mountImisModuleAudit(app, deps = {}) {
  const { auth, asyncHandler } = deps;
  if (!app || !auth) return;

  const guard = [auth].filter(Boolean);

  app.get(
    "/api/imis-audit/inventory",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json(getInventory());
    })
  );

  app.get(
    "/api/imis-audit/gaps",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json(getGaps());
    })
  );

  app.get(
    "/api/imis-audit/health",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json(getHealth());
    })
  );
}

module.exports = { mountImisModuleAudit };
