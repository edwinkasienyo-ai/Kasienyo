"use strict";

const { query } = require("../config/db");
const { runModuleHealthScan } = require("./moduleHealthService");
const smsService = require("./smsService");

const RULE_PATTERNS = [
  {
    keywords: ["button", "click", "not responding", "unresponsive", "registry"],
    module_hint: "institutions-users-registry",
    diagnosis: "UI event handler or module loader may not have mounted.",
    steps: [
      "Hard refresh the dashboard (Ctrl+F5) and confirm bundle rev119 in /api/build-info.",
      "Open DevTools → Console and look for JavaScript errors on page load.",
      "Governance → Live Configuration → Module Diagnostics → Run Health Check.",
      "Verify the user has module rights in Access Control for the target module."
    ]
  },
  {
    keywords: ["sms", "otp", "text message", "africa"],
    module_hint: "system-config",
    diagnosis: "SMS/OTP channel misconfiguration or provider sandbox restriction.",
    steps: [
      "Live Configuration → verify Africa's Talking or Twilio credentials.",
      "GET /api/health/messaging — confirm sms_channel_ready is true.",
      "If AT sandbox, register test numbers in Africa's Talking dashboard.",
      "Check sms_dispatch_log for recent failures."
    ]
  },
  {
    keywords: ["login", "password", "locked", "brute"],
    module_hint: "security-audit",
    diagnosis: "Authentication lockout, rate limit, or credential mismatch.",
    steps: [
      "Security → Account Lockout & Recovery to unlock affected users.",
      "Review audit logs for LOGIN_FAILED spikes.",
      "Confirm JWT_SECRET unchanged between restarts (invalidates sessions).",
      "Verify OTP channel if IMIS_LOGIN_REQUIRE_OTP is enabled."
    ]
  },
  {
    keywords: ["template", "exam paper", "download", "pdf"],
    module_hint: "document-templates",
    diagnosis: "Template missing, inactive, or render pipeline error.",
    steps: [
      "Governance → Templates → confirm active template for module/type.",
      "Run Sandbox Test on the template.",
      "Module Diagnostics → link to Template Management for amendments.",
      "Check server logs for templateRenderService errors."
    ]
  },
  {
    keywords: ["slow", "timeout", "hang", "performance"],
    module_hint: "system-ops-center",
    diagnosis: "API latency, SMS queue backlog, or heavy dashboard refresh.",
    steps: [
      "GET /api/health — review database latency_ms and SMS queue_depth.",
      "Reduce concurrent users or upgrade VPS memory if on 512MB plan.",
      "Confirm dashboard auto-refresh is not blocked by browser extensions.",
      "Review PERFORMANCE-AUDIT.md for interval tuning."
    ]
  }
];

function matchRules(description) {
  const text = String(description || "").toLowerCase();
  return RULE_PATTERNS.filter((rule) => rule.keywords.some((kw) => text.includes(kw)));
}

async function fetchRecentErrors(moduleHint, limit = 15) {
  const params = [];
  let where = "created_at >= DATE_SUB(NOW(), INTERVAL 48 HOUR)";
  if (moduleHint) {
    where += " AND (entity_name LIKE ? OR action LIKE ? OR details_json LIKE ?)";
    const like = `%${moduleHint}%`;
    params.push(like, like, like);
  }
  const rows = await query(
    `SELECT id, action, entity_name, entity_id, actor_role, institution_id, created_at,
            LEFT(details_json, 400) AS details_preview
     FROM activity_logs
     WHERE ${where}
     ORDER BY created_at DESC
     LIMIT ${Math.min(Math.max(limit, 1), 50)}`,
    params
  ).catch(() => []);
  return Array.isArray(rows) ? rows : [];
}

async function tryOpenAiDiagnosis({ description, context }) {
  const apiKey = String(process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) return null;
  try {
    const OpenAI = require("openai");
    const client = new OpenAI({ apiKey });
    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_DIAGNOSTICS_MODEL || "gpt-4o-mini",
      temperature: 0.2,
      max_tokens: 600,
      messages: [
        {
          role: "system",
          content:
            "You are an IMIS school ERP diagnostics assistant. Return JSON: { diagnosis, severity, suggested_steps[] }. No code edits — runtime/config fixes only."
        },
        {
          role: "user",
          content: `Issue: ${description}\n\nContext:\n${JSON.stringify(context).slice(0, 4000)}`
        }
      ]
    });
    const text = completion.choices?.[0]?.message?.content || "";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) return JSON.parse(jsonMatch[0]);
  } catch (_) {
    return null;
  }
  return null;
}

async function runDiagnostics({ description, moduleKey = null, browserHint = null, user = null }) {
  const startedAt = Date.now();
  const desc = String(description || "").trim();
  if (!desc) {
    return { error: "description is required." };
  }

  const matchedRules = matchRules(desc);
  const inferredModule = moduleKey || matchedRules[0]?.module_hint || null;
  const [health, recentErrors, smsHealth] = await Promise.all([
    runModuleHealthScan(),
    fetchRecentErrors(inferredModule),
    smsService.getHealthStatus().catch(() => ({ ready: false, warnings: ["SMS health unavailable"] }))
  ]);

  const context = {
    inferred_module: inferredModule,
    health_summary: health.summary,
    sms_ready: smsHealth.ready,
    recent_error_count: recentErrors.length,
    browser_hint: browserHint || null,
    actor_role: user?.role || null
  };

  let diagnosis = matchedRules[0]?.diagnosis || "General operational issue — review health check and audit logs.";
  let suggestedSteps = matchedRules[0]?.steps || [
    "Run Module Health Check in Live Configuration.",
    "Review recent audit log entries for the affected module.",
    "Hard refresh dashboard and confirm rev119 bundle.",
    "If issue persists, apply code fix via git deploy (API cannot edit production source)."
  ];
  let severity = health.summary.error > 0 ? "high" : health.summary.partial > 0 ? "medium" : "low";
  let source = "rule_based";

  const aiResult = await tryOpenAiDiagnosis({ description: desc, context });
  if (aiResult?.diagnosis) {
    diagnosis = aiResult.diagnosis;
    if (Array.isArray(aiResult.suggested_steps) && aiResult.suggested_steps.length) {
      suggestedSteps = aiResult.suggested_steps;
    }
    if (aiResult.severity) severity = String(aiResult.severity).toLowerCase();
    source = "openai";
  }

  return {
    description: desc,
    inferred_module: inferredModule,
    severity,
    diagnosis,
    suggested_steps: suggestedSteps,
    source,
    health_check: health,
    recent_errors: recentErrors,
    browser_hint: browserHint || null,
    runtime_note:
      "Live Configuration handles runtime settings only. Code fixes require Cursor/agent via git deploy — use POST /api/system/remote-update-hook to log deployment payloads.",
    elapsed_ms: Date.now() - startedAt
  };
}

module.exports = { runDiagnostics, matchRules, fetchRecentErrors };
