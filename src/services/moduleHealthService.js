"use strict";

const fs = require("fs");
const path = require("path");
const { query } = require("../config/db");
const { MODULE_KEYS } = require("../config/moduleKeys");
const systemConfigService = require("./systemConfigService");

const ROOT = process.cwd();

/** Module catalog: UI loader path + optional DB probe for API health. */
const MODULE_CATALOG = [
  { key: MODULE_KEYS.EXAM_GENERATION, label: "Exam Generation", group: "Examinations", uiPath: "public/modules/examinations/exam-generation/module.js", dbProbe: "SELECT COUNT(*) AS n FROM document_templates WHERE module_key = 'exam-generation'" },
  { key: MODULE_KEYS.EXAM_DATABASE, label: "Exam Database", group: "Examinations", uiPath: "public/dashboard.js", dbProbe: "SELECT COUNT(*) AS n FROM exam_database_archive LIMIT 1" },
  { key: MODULE_KEYS.EXAM_ENTRY, label: "Exam Entry", group: "Examinations", uiPath: "public/modules/examinations/exam-generation/exam-entry/module.js", dbProbe: "SELECT COUNT(*) AS n FROM exam_question_bank LIMIT 1" },
  { key: MODULE_KEYS.EXAM_SCRIPTS, label: "Exam Scripts", group: "Examinations", uiPath: "public/modules/examinations/exam-generation/exam-scripts/module.js" },
  { key: MODULE_KEYS.ASSESSMENT_REPORTS, label: "Assessment Reports", group: "Examinations", uiPath: "public/modules/examinations/exam-generation/assessment-reports/module.js" },
  { key: MODULE_KEYS.PROGRESS_REPORTS, label: "Progress Reports", group: "Examinations", uiPath: "public/modules/examinations/exam-generation/gradebook/module.js" },
  { key: MODULE_KEYS.GRADEBOOK, label: "Gradebook", group: "Examinations", uiPath: "public/modules/examinations/exam-generation/gradebook/module.js" },
  { key: MODULE_KEYS.ASSESSMENT_TRACKING, label: "Assessment Tracking", group: "Examinations", uiPath: "public/modules/examinations/exam-generation/assessment-tracking/module.js" },
  { key: MODULE_KEYS.EXAM_ANALYTICS, label: "Exam Analytics", group: "Examinations", uiPath: "public/modules/examinations/exam-generation/analytics/module.js" },
  { key: MODULE_KEYS.EXAM_ARCHIVES, label: "Exam Archives", group: "Examinations", uiPath: "public/modules/examinations/archives.js" },
  { key: MODULE_KEYS.ADMISSION, label: "Admission", group: "Core", uiPath: "public/admission-portal.js", dbProbe: "SELECT COUNT(*) AS n FROM learners LIMIT 1" },
  { key: MODULE_KEYS.ATTENDANCE, label: "Attendance", group: "Core", dbProbe: "SELECT COUNT(*) AS n FROM attendance_records LIMIT 1" },
  { key: MODULE_KEYS.FINANCE_FEE_PAYMENTS, label: "Fee Payments", group: "Finance", dbProbe: "SELECT COUNT(*) AS n FROM fee_payments LIMIT 1" },
  { key: MODULE_KEYS.SYSTEM_CONFIG, label: "Live Configuration", group: "Governance", uiPath: "public/modules/template-management/hub.js", dbProbe: "SELECT COUNT(*) AS n FROM system_config" },
  { key: MODULE_KEYS.DOCUMENT_TEMPLATES, label: "Template Management", group: "Governance", uiPath: "public/modules/template-management/hub.js", dbProbe: "SELECT COUNT(*) AS n FROM document_templates" },
  { key: MODULE_KEYS.SECURITY_AUDIT, label: "Security & Audit", group: "Governance", dbProbe: "SELECT COUNT(*) AS n FROM activity_logs LIMIT 1" },
  { key: MODULE_KEYS.SYSTEM_INCIDENT_RESPONSE, label: "Incident Response", group: "Governance", dbProbe: "SELECT COUNT(*) AS n FROM system_security_incidents LIMIT 1" },
  { key: MODULE_KEYS.SYSTEM_BACKUP, label: "System Backup", group: "Governance", dbProbe: "SELECT 1" },
  { key: MODULE_KEYS.CBC_CURRICULUM_EDITOR, label: "CBC Curriculum", group: "Academic", dbProbe: "SELECT COUNT(*) AS n FROM cbc_curriculum LIMIT 1" },
  { key: MODULE_KEYS.MANAGEMENT_TEACHER_RESOURCES, label: "Teacher Resources", group: "Staff", uiPath: "public/modules/teacher-professional/workspace.js" },
  { key: MODULE_KEYS.COMMUNICATION_MESSAGES, label: "Messages", group: "Communication", dbProbe: "SELECT COUNT(*) AS n FROM chat_messages LIMIT 1" }
];

function parseModuleFlag(value) {
  if (value === null || value === undefined || String(value).trim() === "") return true;
  const normalized = String(value).trim().toLowerCase();
  return !["0", "false", "off", "no", "disabled"].includes(normalized);
}

async function isModuleEnabled(moduleKey) {
  const flag = await systemConfigService.get(`feature.module.${moduleKey}`);
  return parseModuleFlag(flag);
}

async function probeModule(mod) {
  let uiOk = true;
  let uiNote = "";
  if (mod.uiPath) {
    const abs = path.join(ROOT, mod.uiPath);
    uiOk = fs.existsSync(abs);
    if (!uiOk) uiNote = `Missing UI loader: ${mod.uiPath}`;
  }

  let apiOk = true;
  let apiNote = "";
  if (mod.dbProbe) {
    try {
      await query(mod.dbProbe);
    } catch (err) {
      apiOk = false;
      apiNote = String(err?.message || "db_probe_failed").slice(0, 180);
    }
  }

  const enabled = await isModuleEnabled(mod.key);
  let status = "working";
  if (!enabled) status = "disabled";
  else if (!uiOk && !apiOk) status = "error";
  else if (!uiOk || !apiOk) status = "partial";

  return {
    key: mod.key,
    label: mod.label,
    group: mod.group || "General",
    status,
    enabled,
    ui: { ok: uiOk, path: mod.uiPath || null, note: uiNote || null },
    api: { ok: apiOk, note: apiNote || null },
    template_link: mod.key.includes("exam") || mod.key.includes("report") || mod.key.includes("template")
      ? "document-templates"
      : null
  };
}

async function runModuleHealthScan() {
  const startedAt = Date.now();
  const modules = [];
  for (const mod of MODULE_CATALOG) {
    // eslint-disable-next-line no-await-in-loop
    modules.push(await probeModule(mod));
  }
  const summary = {
    total: modules.length,
    working: modules.filter((m) => m.status === "working").length,
    partial: modules.filter((m) => m.status === "partial").length,
    error: modules.filter((m) => m.status === "error").length,
    disabled: modules.filter((m) => m.status === "disabled").length
  };
  return {
    scanned_at: new Date().toISOString(),
    elapsed_ms: Date.now() - startedAt,
    summary,
    modules
  };
}

async function getModuleFlagsForApi() {
  const flags = [];
  for (const mod of MODULE_CATALOG) {
    // eslint-disable-next-line no-await-in-loop
    const enabled = await isModuleEnabled(mod.key);
    flags.push({
      key: mod.key,
      label: mod.label,
      config_key: `feature.module.${mod.key}`,
      enabled
    });
  }
  return flags;
}

async function patchModuleFlags(updates = [], userId = null) {
  const normalized = updates.map((entry) => ({
    key: String(entry?.key || "").startsWith("feature.module.")
      ? String(entry.key)
      : `feature.module.${String(entry?.key || "").trim()}`,
    value: entry?.enabled === false || entry?.value === "false" || entry?.value === "0" ? "false" : "true"
  }));
  return systemConfigService.patchDynamicConfig(normalized, userId, "feature_flags");
}

module.exports = {
  MODULE_CATALOG,
  runModuleHealthScan,
  getModuleFlagsForApi,
  patchModuleFlags,
  isModuleEnabled
};
