/**
 * IMIS Security Module v527 — 8 live submodules API.
 */
const { verifyPassword } = require("../src/utils/password");
const securityModule = require("../src/services/securityModuleService");
const auditLedger = require("../src/services/securityAuditLedgerService");
const sessionService = require("../src/services/securitySessionService");
const complianceService = require("../src/services/securityComplianceService");
const orchestrator = require("../src/services/securityOrchestratorService");
const { attachSecurityStreamRoutes } = require("../src/services/securityLiveHub");

function mountSecurityModuleV527(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, ROLES, query } = deps;
  if (!app || !auth || !query) return;

  const emergencyRoles = [
    ROLES?.SUPER_SYSTEM_DEVELOPER,
    ROLES?.SYSTEM_DEVELOPER,
    ROLES?.HEAD_OF_INSTITUTION,
    ROLES?.HEAD_OF_INSTITUTION_2,
    ROLES?.DEPUTY_HEAD_OF_INSTITUTION,
    ROLES?.SYSTEM_ADMINISTRATOR,
    ROLES?.ADMIN,
    ROLES?.ICT_MANAGER
  ].filter(Boolean);

  async function verifyAdminPin(req, pin) {
    const pwd = String(pin || "").trim();
    if (!pwd) return false;
    const instId = Number(req.user?.institution_id || 0);
    const [user] = await query(
      `SELECT password_hash FROM users WHERE id = ? AND institution_id = ? LIMIT 1`,
      [Number(req.user?.id), instId]
    ).catch(() => []);
    if (!user?.password_hash) return false;
    return verifyPassword(pwd, user.password_hash);
  }

  attachSecurityStreamRoutes(app, deps);

  app.get(
    "/api/security/v527/dashboard",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      res.json(await securityModule.getDashboardSummary());
    })
  );

  app.get(
    "/api/security/v527/threats",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      res.json(await securityModule.getThreatEngineData());
    })
  );

  app.post(
    "/api/security/v527/threats/action",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const action = String(req.body?.action || "").toLowerCase();
      const ip = String(req.body?.ip || "").trim();
      const threatId = String(req.body?.threat_id || "").trim();
      if (action === "block" && ip) {
        await orchestrator.blockIp(ip, `Manual block — ${threatId}`, req.user);
        await orchestrator.handleEvent({ type: "BLOCK", severity: "HIGH", ip, message: `IP blocked: ${ip}`, resource: `ip/${ip}` }, req);
        return res.json({ message: "IP blocked.", ip });
      }
      if (action === "throttle" && ip) {
        await orchestrator.handleEvent({ type: "THROTTLE", severity: "MEDIUM", ip, message: `IP throttled: ${ip}` }, req);
        return res.json({ message: "IP throttled.", ip });
      }
      if (action === "watch" && threatId) {
        await orchestrator.handleEvent({ type: "WATCH", severity: "LOW", message: `Watching threat ${threatId}` }, req);
        return res.json({ message: "Threat marked for watch." });
      }
      return res.status(400).json({ error: "Unknown threat action." });
    })
  );

  app.get(
    "/api/security/v527/threats/:incidentId/attempts",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const incidentId = String(req.params?.incidentId || "").trim();
      if (!incidentId) return res.status(400).json({ error: "incidentId is required." });
      const attempts = await orchestrator.getThreatAttempts(incidentId);
      res.json({ incident_id: incidentId, attempts, count: attempts.length });
    })
  );

  app.get(
    "/api/security/v527/intrusion",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      res.json(await securityModule.getIntrusionShieldData());
    })
  );

  app.get(
    "/api/security/v527/lockdown",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      res.json(await securityModule.getLockdownStatus());
    })
  );

  app.post(
    "/api/security/v527/lockdown",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const level = Number(req.body?.level || 0);
      const pin = req.body?.pin;
      const note = String(req.body?.note || "").trim();
      const pinOk = await verifyAdminPin(req, pin);
      if (!pinOk) return res.status(403).json({ error: "Invalid admin PIN (use your account password)." });
      const result = await securityModule.executeLockdown(level, req, note);
      if (!result.ok) return res.status(400).json(result);
      res.json({ message: `Lockdown Level ${level} activated.`, ...result });
    })
  );

  app.post(
    "/api/security/v527/lockdown/restore",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const pin = req.body?.pin;
      const pinOk = await verifyAdminPin(req, pin);
      if (!pinOk) return res.status(403).json({ error: "Invalid admin PIN." });
      const result = await securityModule.restoreLockdown(req, String(req.body?.note || ""));
      res.json({ message: "System restored.", ...result });
    })
  );

  app.get(
    "/api/security/v527/sessions",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      const sessions = await sessionService.listActiveSessions();
      const stats = await sessionService.getSessionStats();
      res.json({ sessions, stats });
    })
  );

  app.post(
    "/api/security/v527/sessions/kill",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const sessionId = req.body?.session_id;
      const killAll = Boolean(req.body?.kill_all);
      if (killAll) {
        const result = await sessionService.killAllSessionsExcept(req.body?.except_session_id, req.user?.id);
        await orchestrator.handleEvent({ type: "KILL_ALL_SESSIONS", severity: "HIGH", message: "Bulk session kill", resource: "sessions/all" }, req);
        return res.json({ message: "All sessions terminated.", ...result });
      }
      const result = await sessionService.killSession(sessionId, req.user?.id);
      if (!result.ok) return res.status(404).json(result);
      await orchestrator.handleEvent(
        { type: "KILL_SESSION", severity: "MEDIUM", sessionId, message: `Session ${sessionId} killed`, resource: `session/${sessionId}` },
        req
      );
      res.json({ message: "Session terminated.", ...result });
    })
  );

  app.get(
    "/api/security/v527/audit",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const entries = await auditLedger.listAuditEntries({
        limit: req.query?.limit || 100,
        action: req.query?.action || "",
        severity: req.query?.severity || "",
        ip: req.query?.ip || ""
      });
      const integrity = await auditLedger.verifyHashChain(500);
      const stats = await auditLedger.getAuditStats();
      res.json({ entries, integrity, stats });
    })
  );

  app.get(
    "/api/security/v527/compliance",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      let result = complianceService.getLastComplianceResult();
      if (!result) {
        const backup = require("../src/services/backupService").getBackupStatus();
        result = await complianceService.checkPolicyViolations({ backupStatus: backup });
      }
      res.json(result);
    })
  );

  app.post(
    "/api/security/v527/compliance/run",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const backup = require("../src/services/backupService").getBackupStatus();
      const result = await complianceService.checkPolicyViolations({ backupStatus: backup });
      await orchestrator.handleEvent({ type: "COMPLIANCE_CHECK", severity: "LOW", message: `Compliance score: ${result.score}%`, resource: "compliance/engine" }, req);
      res.json(result);
    })
  );

  app.get(
    "/api/security/v527/backup",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      res.json(await securityModule.getBackupVaultData());
    })
  );

  app.post(
    "/api/security/v527/backup/run",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const result = await securityModule.runBackupNow(req);
      res.json({ message: "Backup triggered.", ...result });
    })
  );

  app.post(
    "/api/security/v527/events",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const result = await orchestrator.handleEvent(req.body || {}, req);
      res.json(result);
    })
  );
}

module.exports = { mountSecurityModuleV527 };
