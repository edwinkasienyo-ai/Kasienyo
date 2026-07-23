"use strict";

const { buildDeploymentDashboardPayload } = require("../src/services/deploymentAuditService");

function mountDeploymentCenterRoutes(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, ROLES } = deps;
  if (!app || !auth) return;

  const guard = [
    auth,
    enforceRole?.([
      ROLES?.SUPER_SYSTEM_DEVELOPER,
      ROLES?.SYSTEM_DEVELOPER,
      ROLES?.SYSTEM_ADMINISTRATOR
    ])
  ].filter(Boolean);

  app.get(
    "/api/deployment/dashboard",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json(buildDeploymentDashboardPayload());
    })
  );

  app.post(
    "/api/deployment/impact-report/generate",
    ...guard,
    asyncHandler(async (_req, res) => {
      const { execSync } = require("child_process");
      const path = require("path");
      const script = path.join(__dirname, "..", "scripts", "generate-deployment-impact-report.js");
      execSync(`node "${script}"`, { stdio: "inherit" });
      res.json({ ok: true, message: "Deployment impact report generated.", ...buildDeploymentDashboardPayload() });
    })
  );
}

module.exports = { mountDeploymentCenterRoutes };
