/**
 * IMIS Security, Recovery & Emergency Response API (rev304).
 */
const systemSecurityStateService = require("../src/services/systemSecurityStateService");
const { getBackupStatus, runFullBackup } = require("../src/services/backupService");
const threatMonitorService = require("../src/services/threatMonitorService");
const columnEncryptionService = require("../src/services/columnEncryptionService");
const mfaEnforcementService = require("../src/services/mfaEnforcementService");
const { ALL_PORTAL_ROLE_ENTRIES } = require("../src/config/portalRoleCatalog");
const {
  withDemoThreats,
  withDemoTimeline,
  getDemoSocMetrics,
  getDemoEmergencyDashboardExtras
} = require("../src/services/securityDemoDataService");
const {
  dispatchEmergencyControlAlert,
  EMERGENCY_ALERT_ACTIONS,
  getSecurityAlertAudit,
  sendDemoSecurityAlert
} = require("../src/services/securityAlertService");

function mountSecurityEmergency(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, ROLES, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const emergencyRoles = [ROLES?.SUPER_SYSTEM_DEVELOPER, ROLES?.SYSTEM_DEVELOPER].filter(Boolean);

  async function ensureSecurityTables() {
    await query(`
      CREATE TABLE IF NOT EXISTS security_audit_immutable (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        institution_id BIGINT UNSIGNED NULL,
        actor_user_id BIGINT UNSIGNED NULL,
        actor_role VARCHAR(80) NULL,
        module_key VARCHAR(120) NULL,
        action VARCHAR(80) NOT NULL,
        entity_type VARCHAR(80) NULL,
        entity_id BIGINT UNSIGNED NULL,
        ip_address VARCHAR(64) NULL,
        user_agent VARCHAR(255) NULL,
        old_value_json JSON NULL,
        new_value_json JSON NULL,
        detail_json JSON NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        KEY idx_sec_audit_created (created_at),
        KEY idx_sec_audit_actor (actor_user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    await query(`
      CREATE TABLE IF NOT EXISTS record_version_history (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        institution_id BIGINT UNSIGNED NULL,
        entity_type VARCHAR(80) NOT NULL,
        entity_id BIGINT UNSIGNED NOT NULL,
        version_no INT NOT NULL DEFAULT 1,
        snapshot_json JSON NOT NULL,
        changed_by BIGINT UNSIGNED NULL,
        change_reason VARCHAR(255) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        KEY idx_record_versions_entity (entity_type, entity_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  }

  async function logImmutableSecurity(req, action, detail = {}) {
    try {
      await ensureSecurityTables();
      await query(
        `INSERT INTO security_audit_immutable
         (institution_id, actor_user_id, actor_role, module_key, action, detail_json, ip_address, user_agent)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(req.user?.institution_id || 0) || null,
          Number(req.user?.id || 0) || null,
          String(req.user?.role || ""),
          "security-emergency",
          action,
          JSON.stringify(detail || {}),
          String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").slice(0, 64),
          String(req.headers["user-agent"] || "").slice(0, 255)
        ]
      );
    } catch (_) {
      /* noop */
    }
    if (auditLog) {
      await auditLog(req.user, action, "security_emergency", null, detail).catch(() => {});
    }
  }

  app.get(
    "/api/security/emergency/state",
    auth,
    asyncHandler(async (_req, res) => {
      res.json({ state: systemSecurityStateService.getSecurityState() });
    })
  );

  app.get(
    "/api/security/emergency/dashboard",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      const state = systemSecurityStateService.getSecurityState();
      const backup = getBackupStatus();
      let threats = [];
      try {
        threats = await threatMonitorService.listThreats({ status: "OPEN", limit: 20 });
      } catch (_) {
        threats = [];
      }
      const encryption = columnEncryptionService.getEncryptionStatus();
      const mfaStatus = await mfaEnforcementService.getMfaStatus();
      const trustedDevices = await mfaEnforcementService.listTrustedDevices({ limit: 50 });
      const autoFreeze = threatMonitorService.getAutoFreezeStatus?.() || { auto_frozen: false };
      const mfaByRole = ALL_PORTAL_ROLE_ENTRIES.slice(0, 40).map((entry) => ({
        role: entry.role || entry.id,
        label: entry.label || entry.role,
        mfa_required: mfaEnforcementService.isMfaRequiredForRole(entry.role || entry.id)
      }));
      const demoExtras = getDemoEmergencyDashboardExtras();
      const threatPack = withDemoThreats(threats);
      res.json({
        state,
        backup: backup?.last_backup ? backup : demoExtras.backup,
        encryption,
        mfa: { ...mfaStatus, enforce_config: mfaEnforcementService.getEnforceConfig(), by_role: mfaByRole },
        trusted_devices: trustedDevices.length ? trustedDevices : demoExtras.trusted_devices,
        auto_freeze: autoFreeze,
        backup_tiers: backup.tiers || demoExtras.backup.tiers || {},
        worm_status: backup.worm_status || demoExtras.backup.worm_status || {},
        cloud_sync_status: backup.cloud_sync_status || demoExtras.backup.cloud_sync_status || {},
        open_threats: threatPack.threats.length || demoExtras.open_threats,
        threats: threatPack.threats.slice(0, 10),
        portal_roles_count: ALL_PORTAL_ROLE_ENTRIES.length,
        demo_mode: threatPack.demo_mode || !backup?.last_backup
      });
    })
  );

  app.get(
    "/api/security/mfa/status",
    auth,
    asyncHandler(async (req, res) => {
      const status = await mfaEnforcementService.getMfaStatus(req.user?.id);
      res.json(status);
    })
  );

  app.post(
    "/api/security/mfa/enforce-config",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const config = mfaEnforcementService.updateEnforceConfig(req.body || {});
      await logImmutableSecurity(req, "MFA_ENFORCE_CONFIG", { config });
      res.json({ message: "MFA enforcement config updated.", config });
    })
  );

  app.get(
    "/api/security/device-trust",
    auth,
    asyncHandler(async (req, res) => {
      const devices = await mfaEnforcementService.listTrustedDevices({
        userId: req.query?.user_id || req.user?.id,
        limit: req.query?.limit || 100
      });
      res.json({ devices });
    })
  );

  app.post(
    "/api/security/device-trust/approve",
    auth,
    asyncHandler(async (req, res) => {
      const fp = mfaEnforcementService.extractDeviceFingerprint(req);
      const targetUserId = Number(req.body?.user_id || req.user?.id);
      if (!fp) return res.status(400).json({ error: "device_fingerprint or X-Device-Fingerprint header required." });
      const result = await mfaEnforcementService.registerTrustedDevice(targetUserId, fp, {
        geoCountry: req.body?.geo_country,
        geoCity: req.body?.geo_city,
        userAgent: req.headers["user-agent"]
      });
      await logImmutableSecurity(req, "DEVICE_TRUST_APPROVE", { user_id: targetUserId, fingerprint: fp.slice(0, 16) });
      res.json({ message: "Device trusted.", ...result });
    })
  );

  app.get(
    "/api/security/emergency/alert-audit",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      res.json(getSecurityAlertAudit());
    })
  );

  app.post(
    "/api/security/emergency/test-alert",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const result = await sendDemoSecurityAlert({
        actor: {
          id: req.user?.id,
          role: req.user?.role,
          username: req.user?.username,
          institution_id: req.user?.institution_id
        }
      });
      await logImmutableSecurity(req, "SECURITY_DEMO_ALERT", {
        channels: result.channels,
        any_ok: result.any_ok
      });
      res.json(result);
    })
  );

  app.post(
    "/api/security/emergency/action",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const action = String(req.body?.action || "").trim().toLowerCase();
      const note = String(req.body?.note || "").trim();
      const current = systemSecurityStateService.getSecurityState();
      const patch = { note: note || current.note };

      if (action === "read_only_on") patch.read_only_mode = true;
      else if (action === "read_only_off") patch.read_only_mode = false;
      else if (action === "freeze_on") patch.freeze_database = true;
      else if (action === "freeze_off") patch.freeze_database = false;
      else if (action === "lock_system_on") patch.lock_system = true;
      else if (action === "lock_system_off") patch.lock_system = false;
      else if (action === "disable_apis_on") patch.disable_apis = true;
      else if (action === "disable_apis_off") patch.disable_apis = false;
      else if (action === "disable_exports_on") patch.disable_exports = true;
      else if (action === "disable_exports_off") patch.disable_exports = false;
      else if (action === "recovery_on") patch.recovery_mode = true;
      else if (action === "recovery_off") patch.recovery_mode = false;
      else if (action === "reset_all") {
        systemSecurityStateService.resetSecurityState(req.user);
        await logImmutableSecurity(req, "SECURITY_RESET_ALL", { note });
        const next = systemSecurityStateService.getSecurityState();
        let alertDispatched = false;
        if (EMERGENCY_ALERT_ACTIONS.has(action)) {
          try {
            await dispatchEmergencyControlAlert({
              action,
              actor: {
                id: req.user?.id,
                role: req.user?.role,
                username: req.user?.username,
                institution_id: req.user?.institution_id
              },
              note,
              state: next,
              ipAddress: String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "")
                .split(",")[0]
                .trim()
            });
            alertDispatched = true;
          } catch (err) {
            // eslint-disable-next-line no-console
            console.error("[security-emergency] alert dispatch failed:", err?.message || err);
          }
        }
        return res.json({
          message: alertDispatched
            ? "All emergency controls cleared. Super System Developer alerted by email/SMS."
            : "All emergency controls cleared.",
          state: next,
          alert_dispatched: alertDispatched
        });
      } else if (action === "run_backup") {
        const result = await runFullBackup().catch((err) => ({ error: err.message }));
        await logImmutableSecurity(req, "SECURITY_RUN_BACKUP", { result });
        return res.json({ message: "Backup triggered.", result, state: systemSecurityStateService.getSecurityState() });
      } else {
        return res.status(400).json({ error: "Unknown emergency action." });
      }

      const next = systemSecurityStateService.updateSecurityState(patch, req.user);
      await logImmutableSecurity(req, `SECURITY_${action.toUpperCase()}`, { patch, note });
      let alertDispatched = false;
      if (EMERGENCY_ALERT_ACTIONS.has(action)) {
        try {
          await dispatchEmergencyControlAlert({
            action,
            actor: {
              id: req.user?.id,
              role: req.user?.role,
              username: req.user?.username,
              institution_id: req.user?.institution_id
            },
            note,
            state: next,
            ipAddress: String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "")
              .split(",")[0]
              .trim()
          });
          alertDispatched = true;
        } catch (err) {
          // eslint-disable-next-line no-console
          console.error("[security-emergency] alert dispatch failed:", err?.message || err);
        }
      }
      res.json({
        message: alertDispatched
          ? "Security state updated. Super System Developer alerted by email/SMS."
          : "Security state updated.",
        state: next,
        alert_dispatched: alertDispatched
      });
    })
  );

  app.get(
    "/api/security/emergency/audit-immutable",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      await ensureSecurityTables();
      const rows = await query(
        `SELECT id, institution_id, actor_user_id, actor_role, action, detail_json, ip_address, created_at
         FROM security_audit_immutable ORDER BY id DESC LIMIT 200`
      ).catch(() => []);
      res.json({ rows });
    })
  );

  app.get(
    "/api/admission/portal-staff-roles",
    auth,
    asyncHandler(async (req, res) => {
      const hidePlatform = !deps.isSuperSystemDeveloperRole?.(req.user?.role);
      const teaching = ALL_PORTAL_ROLE_ENTRIES.filter((r) => r.category === "teaching-staff");
      const support = ALL_PORTAL_ROLE_ENTRIES.filter((r) => r.category === "support-staff");
      const bom = ALL_PORTAL_ROLE_ENTRIES.filter((r) => r.category === "bom-pa");
      const community = ALL_PORTAL_ROLE_ENTRIES.filter((r) =>
        ["parent", "learner", "service-provider"].includes(r.category)
      );
      const platform = hidePlatform
        ? []
        : ALL_PORTAL_ROLE_ENTRIES.filter((r) => ["developer", "tsc", "moe"].includes(r.category));
      const mapEntry = (entry) => ({
        value: entry.value,
        label: entry.label,
        category: entry.category
      });
      const all = [...teaching, ...support, ...bom, ...community, ...platform].map(mapEntry);
      res.json({
        teaching: teaching.map(mapEntry),
        support: support.map(mapEntry),
        bom: bom.map(mapEntry),
        community: community.map(mapEntry),
        platform: platform.map(mapEntry),
        all,
        total: all.length
      });
    })
  );

  app.get(
    "/api/security/soc/dashboard",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      const state = systemSecurityStateService.getSecurityState();
      let threats = [];
      let failedLogins = 0;
      let openIncidents = 0;
      try {
        threats = await threatMonitorService.listThreats({ status: "OPEN", limit: 20 });
      } catch (_) {
        threats = [];
      }
      try {
        const loginRow = await query(
          `SELECT COUNT(*) AS n FROM activity_logs
           WHERE action LIKE '%LOGIN%FAILED%' AND created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)`
        );
        failedLogins = Number(loginRow?.[0]?.n || 0);
      } catch (_) {
        failedLogins = 0;
      }
      try {
        const incRow = await query(
          `SELECT COUNT(*) AS n FROM system_security_incidents
           WHERE UPPER(status) IN ('OPEN','IN_PROGRESS')`
        );
        openIncidents = Number(incRow?.[0]?.n || 0);
      } catch (_) {
        openIncidents = 0;
      }
      const emergencyFlagsOn = [
        state.read_only_mode,
        state.freeze_database,
        state.lock_system,
        state.disable_apis,
        state.disable_exports,
        state.recovery_mode
      ].filter(Boolean).length;
      const demo = getDemoSocMetrics();
      const threatPack = withDemoThreats(threats);
      res.json({
        open_threats: threatPack.threats.length || demo.open_threats,
        open_incidents: openIncidents || demo.open_incidents,
        failed_logins_24h: failedLogins || demo.failed_logins_24h,
        emergency_flags_on: emergencyFlagsOn || demo.emergency_flags_on,
        state,
        demo_mode: threatPack.demo_mode || !openIncidents
      });
    })
  );

  app.get(
    "/api/security/threat-intel/dashboard",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (_req, res) => {
      let threats = [];
      try {
        threats = await threatMonitorService.listThreats({ status: "OPEN", limit: 30 });
      } catch (_) {
        threats = [];
      }
      const threatPack = withDemoThreats(threats);
      res.json({
        open_threats: threatPack.threats.length,
        threats: threatPack.threats.slice(0, 15),
        auto_freeze: threatMonitorService.getAutoFreezeStatus?.() || { auto_frozen: false },
        portal_roles_count: ALL_PORTAL_ROLE_ENTRIES.length,
        demo_mode: threatPack.demo_mode
      });
    })
  );

  app.post(
    "/api/security/lockdown/action",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const action = String(req.body?.action || "").trim().toLowerCase();
      const note = String(req.body?.note || "").trim();
      const patch = { note };
      if (action === "lock_on") patch.lock_system = true;
      else if (action === "lock_off") patch.lock_system = false;
      else if (action === "read_only_on") patch.read_only_mode = true;
      else if (action === "read_only_off") patch.read_only_mode = false;
      else if (action === "apis_off") patch.disable_apis = true;
      else if (action === "apis_on") patch.disable_apis = false;
      else return res.status(400).json({ error: "Unknown lockdown action." });
      const next = systemSecurityStateService.updateSecurityState(patch, req.user);
      await logImmutableSecurity(req, `LOCKDOWN_${action.toUpperCase()}`, { patch, note });
      res.json({ message: "Lockdown state updated.", state: next });
    })
  );

  app.post(
    "/api/security/freeze/action",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      const action = String(req.body?.action || "").trim().toLowerCase();
      const institutionId = Number(req.body?.institution_id || 0) || null;
      const moduleKey = String(req.body?.module_key || "").trim() || null;
      const note = String(req.body?.note || "").trim();
      const patch = { note };
      if (action === "freeze_on") patch.freeze_database = true;
      else if (action === "freeze_off") patch.freeze_database = false;
      else return res.status(400).json({ error: "Unknown freeze action." });
      const next = systemSecurityStateService.updateSecurityState(patch, req.user);
      await logImmutableSecurity(req, `FREEZE_${action.toUpperCase()}`, {
        patch,
        note,
        institution_id: institutionId,
        module_key: moduleKey
      });
      res.json({
        message: institutionId || moduleKey
          ? "Freeze logged for institution/module scope (global flag updated)."
          : "Database freeze state updated.",
        state: next,
        institution_id: institutionId,
        module_key: moduleKey
      });
    })
  );

  app.get(
    "/api/security/forensics/timeline",
    auth,
    enforceRole?.(emergencyRoles),
    asyncHandler(async (req, res) => {
      await ensureSecurityTables();
      const limit = Math.min(Math.max(Number(req.query?.limit || 80), 1), 200);
      const rows = await query(
        `SELECT id, institution_id, actor_user_id, actor_role, action, detail_json, ip_address, user_agent, created_at
         FROM security_audit_immutable ORDER BY id DESC LIMIT ${limit}`
      ).catch(() => []);
      const pack = withDemoTimeline(rows);
      res.json(pack);
    })
  );
}

module.exports = { mountSecurityEmergency };
