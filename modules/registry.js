"use strict";

/**
 * Enterprise module map — links business modules to UI and backend locations.
 * Runtime logic remains in src/app.js and public/dashboard.js until split per module.
 */
const MODULES = [
  { key: "institutions", label: "Institutions", backend: "src/app.js", frontend: "public/dashboard.js" },
  { key: "students", label: "Learners / Admission", backend: "src/app.js", frontend: "public/dashboard.js" },
  { key: "staff", label: "Staff", backend: "src/app.js", frontend: "public/dashboard.js" },
  { key: "parents", label: "Parents", backend: "src/app.js", frontend: "public/dashboard.js" },
  { key: "finance", label: "Finance", backend: "src/app.js", frontend: "public/dashboard.js" },
  { key: "exams", label: "Examinations", backend: "src/app.js", frontend: "public/dashboard.js", ui: "public/modules/examinations" },
  { key: "questionbanks", label: "Question Banks", backend: "src/app.js", storage: "QuestionBank" },
  { key: "notes", label: "Notes / Curriculum", backend: "src/services/localCurriculumImportService.js" },
  { key: "attendance", label: "Attendance", backend: "src/app.js", frontend: "public/dashboard.js" },
  { key: "reports", label: "Reports", services: "services/reports" },
  { key: "analytics", label: "Analytics", services: "services/analytics" },
  { key: "uploads", label: "Uploads", services: "services/storage/uploadService.js" },
  { key: "notifications", label: "Notifications", services: "services/notifications" },
  { key: "sms", label: "SMS", services: "services/sms" },
  { key: "otp", label: "OTP / MFA", services: "services/otp" },
  { key: "settings", label: "Settings", backend: "src/services/systemConfigService.js" },
  { key: "audit", label: "Audit", services: "services/audit" },
  { key: "authentication", label: "Authentication", services: "services/auth" }
];

function listModules() {
  return MODULES.slice();
}

function getModule(key = "") {
  const normalized = String(key || "").trim().toLowerCase();
  return MODULES.find((row) => row.key === normalized) || null;
}

module.exports = { MODULES, listModules, getModule };
