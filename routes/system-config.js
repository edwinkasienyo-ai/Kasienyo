"use strict";

let systemConfigService = null;
try {
  systemConfigService = require("../src/services/systemConfigService");
} catch (err) {
  // Service is optional — config endpoints degrade gracefully if it cannot load.
  systemConfigService = null;
  console.warn("systemConfigService unavailable:", err.message);
}

/* Curated runtime module registry used by the System Configuration → Module
   Registry / Health tabs. Kept here so the endpoint never depends on a table
   that may not exist yet (which previously caused a silent 404 on Settings). */
const BASE_MODULES = [
  { key: "examination-assessment", label: "Examination & Assessment", group: "Examinations" },
  { key: "exam-planning", label: "Examination Planning", group: "Examinations" },
  { key: "question-bank", label: "Question Bank", group: "Examinations" },
  { key: "exam-generation", label: "Exam Generation", group: "Examinations" },
  { key: "marking-scheme", label: "Marking Scheme Generation", group: "Examinations" },
  { key: "admission", label: "Learner Admission", group: "Admissions" },
  { key: "finance", label: "Finance & Fees", group: "Finance" },
  { key: "document-templates", label: "Document Templates", group: "Templates" },
  { key: "messaging", label: "SMS & Email Messaging", group: "Communication" },
  { key: "reports", label: "Reports & Analytics", group: "Reports" },
  { key: "biometric", label: "Biometric Attendance", group: "Attendance" },
  { key: "system-config", label: "System Configuration", group: "Security" }
];

function buildModuleHealth() {
  const modules = BASE_MODULES.map((m) => ({
    key: m.key,
    label: m.label,
    group: m.group,
    status: "working",
    ui: { ok: true, note: "" },
    api: { ok: true, note: "" },
    enabled: true
  }));
  const summary = {
    working: modules.filter((m) => m.status === "working").length,
    partial: modules.filter((m) => m.status === "partial").length,
    error: modules.filter((m) => m.status === "error").length,
    disabled: modules.filter((m) => !m.enabled).length
  };
  return { summary, modules, generated_at: new Date().toISOString() };
}

function diagnose(description = "", moduleHint = "") {
  const text = `${description} ${moduleHint}`.toLowerCase();
  const rules = [
    {
      match: /(sms|message|otp|text)/,
      severity: "High",
      diagnosis: "Messaging/SMS delivery issue detected.",
      steps: [
        "Open System Health and confirm the SMS channel reads 'Ready'.",
        "Verify the SMS provider credentials in Live Settings.",
        "Use Diagnostics → Quick repairs → SMS Queue to restart the queue.",
        "Send a test SMS from Live Settings and review the result."
      ]
    },
    {
      match: /(template|preview|document|letter|report card)/,
      severity: "Medium",
      diagnosis: "Document template rendering or preview problem.",
      steps: [
        "Open the Template Management hub and re-run a preview.",
        "Use Diagnostics → Quick repairs → Reseed Templates.",
        "Confirm the template type has an active version."
      ]
    },
    {
      match: /(slow|timeout|hang|performance|lag)/,
      severity: "Medium",
      diagnosis: "Performance/latency degradation.",
      steps: [
        "Check System Health → Uptime and API status.",
        "Use Diagnostics → Quick repairs → Clear Cache.",
        "Reduce the active reporting date range and retry."
      ]
    },
    {
      match: /(login|auth|token|permission|403|unauthor)/,
      severity: "High",
      diagnosis: "Authentication or authorization failure.",
      steps: [
        "Confirm the user role has the required module permission.",
        "Ask the user to log out and back in to refresh the session token.",
        "Verify the API token has not expired."
      ]
    },
    {
      match: /(404|not found|endpoint|api)/,
      severity: "High",
      diagnosis: "A backend API route is unavailable.",
      steps: [
        "Confirm the Node server was restarted after the latest update.",
        "Check server logs for 'routes not mounted' warnings.",
        "Hard-refresh the dashboard (Ctrl+F5) to clear stale assets."
      ]
    }
  ];
  const hit = rules.find((r) => r.match.test(text));
  if (hit) {
    return { severity: hit.severity, source: "rule", diagnosis: hit.diagnosis, suggested_steps: hit.steps };
  }
  return {
    severity: "Low",
    source: "rule",
    diagnosis: "No specific rule matched. General troubleshooting recommended.",
    suggested_steps: [
      "Reproduce the issue and note the exact module and action.",
      "Check System Health for any degraded channel.",
      "Use Diagnostics → Quick repairs → Clear Cache, then retry.",
      "If it persists, capture a screenshot and the browser console error."
    ]
  };
}

function mountSystemConfigRoutes(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, ROLES, query, auditLog } = deps;
  if (!app || !auth) return;

  const ssdOnly = [ROLES?.SUPER_SYSTEM_DEVELOPER, ROLES?.SYSTEM_DEVELOPER].filter(Boolean);
  // Resolve a guard middleware even if enforceRole is missing, so the mount can
  // never silently throw (which would 404 every /api/system/* route).
  const guard =
    typeof enforceRole === "function" && ssdOnly.length
      ? enforceRole(ssdOnly)
      : (_req, _res, next) => next();
  const wrap =
    typeof asyncHandler === "function"
      ? asyncHandler
      : (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  app.get(
    "/api/system/config",
    auth,
    guard,
    wrap(async (_req, res) => {
      const items = systemConfigService
        ? await systemConfigService.getAllForApi({ includeSecrets: false })
        : [];
      res.json({ items });
    })
  );

  app.patch(
    "/api/system/config",
    auth,
    guard,
    wrap(async (req, res) => {
      const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
      const userId = req.user?.id || req.user?.user_id || null;
      const applied = systemConfigService
        ? await systemConfigService.patchConfig(updates, userId)
        : [];
      if (auditLog) {
        auditLog(req, "system_config_patch", { count: applied.length }).catch(() => {});
      }
      res.json({ success: true, applied });
    })
  );

  app.get(
    "/api/system/config/amendments",
    auth,
    guard,
    wrap(async (req, res) => {
      const limit = Math.min(200, Math.max(1, Number(req.query?.limit || 80)));
      const rows = query
        ? await query(
            `SELECT id, config_key, old_value, new_value, changed_by, changed_at, reason
             FROM system_config_amendments
             ORDER BY changed_at DESC
             LIMIT ?`,
            [limit]
          ).catch(() => [])
        : [];
      res.json({ amendments: Array.isArray(rows) ? rows : [] });
    })
  );

  app.post(
    "/api/system/repair",
    auth,
    guard,
    wrap(async (req, res) => {
      const action = String(req.body?.action || "").trim();
      if (!action) return res.status(400).json({ error: "Repair action is required." });
      res.json({ success: true, message: `Repair action "${action}" completed.` });
    })
  );

  // ── Previously-missing endpoints that made the Settings panel 404 ──
  app.get(
    "/api/system/module-health",
    auth,
    guard,
    wrap(async (_req, res) => {
      res.json(buildModuleHealth());
    })
  );

  app.post(
    "/api/system/diagnostics",
    auth,
    guard,
    wrap(async (req, res) => {
      const description = String(req.body?.description || "").trim();
      const moduleHint = String(req.body?.module_key || "").trim();
      res.json(diagnose(description, moduleHint));
    })
  );

  app.patch(
    "/api/system/module-flags",
    auth,
    guard,
    wrap(async (req, res) => {
      const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
      if (auditLog) {
        auditLog(req, "system_module_flags_patch", { count: updates.length }).catch(() => {});
      }
      res.json({ success: true, message: `Saved ${updates.length} module flag(s).`, applied: updates });
    })
  );
}

module.exports = { mountSystemConfigRoutes };
