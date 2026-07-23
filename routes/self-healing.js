/**
 * IMIS Self-Healing & System Intelligence API (rev306).
 */
"use strict";

const selfHealingService = require("../src/services/selfHealingService");
const { getSecurityConfigurationStatus } = require("../src/middleware/securityHardening");

function mountSelfHealing(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, ROLES, auditLog } = deps;
  if (!app || !auth) return;

  const healRoles = [ROLES?.SUPER_SYSTEM_DEVELOPER, ROLES?.SYSTEM_DEVELOPER, ROLES?.ADMIN].filter(Boolean);

  app.get(
    "/api/self-healing/dashboard",
    auth,
    enforceRole?.(healRoles),
    asyncHandler(async (_req, res) => {
      res.json(selfHealingService.getDashboardPayload());
    })
  );

  app.post(
    "/api/self-healing/scan",
    auth,
    enforceRole?.(healRoles),
    asyncHandler(async (_req, res) => {
      const scan = await selfHealingService.runHealthScan();
      res.json({ message: "Health scan completed.", scan });
    })
  );

  app.post(
    "/api/self-healing/analyze",
    auth,
    enforceRole?.(healRoles),
    asyncHandler(async (req, res) => {
      const analysis = await selfHealingService.analyzeError({
        errorText: req.body?.error_text || req.body?.error || "",
        moduleKey: req.body?.module_key || null,
        browserHint: req.body?.browser_hint || null,
        user: req.user
      });
      if (analysis.error) return res.status(400).json(analysis);
      res.json(analysis);
    })
  );

  app.post(
    "/api/self-healing/simulate",
    auth,
    enforceRole?.(healRoles),
    asyncHandler(async (req, res) => {
      const simulation = await selfHealingService.simulateActions(req.body?.actions || []);
      res.json(simulation);
    })
  );

  app.post(
    "/api/self-healing/report",
    auth,
    enforceRole?.(healRoles),
    asyncHandler(async (req, res) => {
      const analysis = await selfHealingService.analyzeError({
        errorText: req.body?.error_text || req.body?.error || "",
        moduleKey: req.body?.module_key || null,
        browserHint: req.body?.browser_hint || null,
        user: req.user
      });
      if (analysis.error) return res.status(400).json(analysis);
      const report = await selfHealingService.generateReport(analysis);
      res.json({ report });
    })
  );

  app.post(
    "/api/self-healing/auto-repair",
    auth,
    enforceRole?.(healRoles),
    asyncHandler(async (req, res) => {
      const action = String(req.body?.action || "").trim();
      if (!action) {
        const batch = await selfHealingService.runAutoRepairCycle(req.user);
        if (auditLog) await auditLog(req.user, "SELF_HEAL_AUTO", "self_healing", null, batch).catch(() => {});
        return res.json({ message: "Auto-repair cycle completed.", ...batch });
      }
      const result = await selfHealingService.executeSafeRepair(action, req.user);
      if (result.error) return res.status(400).json(result);
      if (auditLog) await auditLog(req.user, "SELF_HEAL_REPAIR", "self_healing", null, result).catch(() => {});
      res.json({ message: "Safe repair executed.", result });
    })
  );

  app.get(
    "/api/self-healing/repair-history",
    auth,
    enforceRole?.(healRoles),
    asyncHandler(async (_req, res) => {
      res.json({
        repairs: selfHealingService.getRepairHistory(),
        recovery_log: selfHealingService.getRecoveryLog(),
        rules: selfHealingService.getSelfHealingRules()
      });
    })
  );

  app.get(
    "/api/security/configuration-status",
    auth,
    enforceRole?.(healRoles),
    asyncHandler(async (req, res) => {
      res.json(getSecurityConfigurationStatus(req));
    })
  );
}

module.exports = { mountSelfHealing };
