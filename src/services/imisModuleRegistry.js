/**
 * IMIS module inventory, directive expectations, and health registry (rev340).
 */
const fs = require("fs");
const path = require("path");

const DASHBOARD_JS = path.join(__dirname, "..", "..", "public", "dashboard.js");

const DIRECTIVE_MODULES = Object.freeze({
  "Learner Management": {
    parents: ["admission", "management-staff-service", "learner-attendance-management"],
    submodules: [
      "admission-learners-registration", "admission-register", "admission-learners-progression",
      "admission-form", "admission-letter", "admission-application-process",
      "admission-parent-guardian", "admission-inactive-learners", "admission-biometric",
      "admission-learners-transition", "admission-alumni-management", "admission-learner-exit"
    ]
  },
  "Parent Management": {
    parents: ["parent-management", "dashboard-parent"],
    submodules: [
      "parent-portal", "parent-register", "parent-communication", "parent-meetings",
      "parent-engagement", "parent-notifications"
    ]
  },
  Staff: {
    parents: ["management-staff-service", "hr-staff-hub", "vacancies-hub", "staff-workforce-management"],
    submodules: [
      "staff-teacher", "staff-support", "staff-tp", "staff-bom", "staff-pa", "staff-sponsors", "staff-sp",
      "hr-staff-exit", "hr-recruitment", "hr-interviews", "hr-appointment", "hr-deployment",
      "hr-promotions", "hr-transfers", "hr-staff-discipline", "hr-staff-development",
      "hr-succession-planning", "hr-workforce-analytics"
    ]
  },
  Attendance: {
    parents: ["learner-attendance-management", "staff-workforce-management", "attendance-ecosystem", "staff-daily-register"],
    submodules: [
      "lam-dashboard", "daily-register", "attendance-database", "lesson-attendance", "exam-attendance",
      "cocurricular", "biometric-centre", "command-centre", "parent-notifications", "corrections", "analytics", "audit",
      "swm-dashboard", "teacher-clock", "support-clock"
    ]
  },
  Exam: {
    parents: ["system-cbc-editor", "system-academic-engine"],
    submodules: []
  },
  Assignment: {
    parents: ["assignments-hub"],
    submodules: [
      "assignments-dashboard", "assignments-centre", "assignments-homework", "assignments-submissions",
      "assignments-marking", "assignments-reports", "assignments-analytics"
    ]
  },
  Library: {
    parents: ["library-management"],
    submodules: [
      "lib-catalog", "lib-borrowing", "lib-returns", "lib-reports",
      "lib-reservations", "lib-fines", "lib-digital-library", "lib-ebooks", "lib-journals",
      "lib-resource-tracking", "lib-library-analytics"
    ]
  },
  Lab: {
    parents: ["laboratory-management"],
    submodules: ["lab-resource-register", "lab-practical-requests", "lab-stock-movements", "lab-reports"]
  },
  ICT: {
    parents: ["ict-management"],
    submodules: [
      "ict-duty-devotion", "ict-assets", "ict-tickets", "ict-maintenance", "ict-reports",
      "ict-device-register", "ict-software-register", "ict-license-management", "ict-network-monitoring",
      "ict-ict-approval", "ict-helpdesk", "ict-ict-security", "ict-ict-analytics"
    ]
  },
  Hostel: {
    parents: ["hostel-management"],
    submodules: [
      "hostel-dashboard", "hostel-beds", "hostel-requests", "hostel-checkin", "hostel-reports",
      "hostel-dormitory-management", "hostel-hostel-attendance", "hostel-hostel-welfare",
      "hostel-hostel-discipline", "hostel-hostel-visitors"
    ]
  },
  Transport: {
    parents: ["transport-management"],
    submodules: [
      "transport-dashboard", "transport-routes", "transport-buses", "transport-requests", "transport-reports",
      "transport-vehicle-register", "transport-driver-register", "transport-vehicle-tracking",
      "transport-fuel-management", "transport-transport-analytics"
    ]
  },
  Procurement: {
    parents: ["procurement-hub"],
    submodules: [
      "proc-dashboard", "proc-planning", "proc-requests", "proc-quotations", "proc-tenders",
      "proc-contracts", "proc-suppliers", "proc-purchase-orders", "proc-grn", "proc-evaluation",
      "proc-reports", "proc-audit", "proc-approvals", "proc-prequalified", "proc-budget-allocation",
      "proc-delivery-tracking", "proc-payments"
    ]
  },
  Stores: {
    parents: ["stores-inventory-management"],
    submodules: [
      "stores-store-register", "stores-stock-in", "stores-stock-out", "stores-transfer",
      "stores-adjustment", "stores-disposal"
    ]
  },
  Finance: {
    parents: ["finance-fee-status"],
    submodules: [
      "finance-fee-status-sub", "finance-fee-structure-sub", "finance-fee-payments-sub",
      "finance-billing", "finance-invoicing", "finance-receipts", "finance-budgeting",
      "finance-cashbook", "finance-bank-reconciliation", "finance-general-ledger",
      "finance-payroll-sub", "finance-salary-advance-sub", "finance-procurement-sub"
    ]
  },
  Payroll: {
    parents: ["finance-fee-status"],
    submodules: ["finance-payroll-sub"]
  },
  Leave: {
    parents: ["leave-recovery-hub", "hr-leave"],
    submodules: [
      "lto-leave-dashboard", "lto-leave-applications", "lto-leave-approvals", "lto-leave-calendar",
      "lto-leave-balances", "lto-leave-analytics", "hr-leave-sub"
    ]
  },
  Discipline: {
    parents: ["misconduct-track"],
    submodules: ["misconduct-entry", "misconduct-database"]
  },
  Counselling: {
    parents: ["welfare-members", "misconduct-track"],
    submodules: [
      "welfare-counselling-sessions", "welfare-referrals", "welfare-follow-up", "welfare-welfare-cases"
    ]
  },
  Communication: {
    parents: ["communication-announcements", "comms-center"],
    submodules: [
      "communication-announcements-sub", "communication-messages-sub", "comms-center-sub", "comm-requests",
      "comm-sms-centre", "comm-email-centre", "comm-circulars", "comm-messaging"
    ]
  },
  Events: {
    parents: ["event-management"],
    submodules: [
      "event-meetings", "event-sports", "event-prize-giving", "event-trips", "event-functions"
    ]
  },
  Reporting: {
    parents: ["reporting-centre"],
    submodules: [
      "report-academic", "report-attendance", "report-financial", "report-hr",
      "report-security", "report-executive"
    ]
  },
  AI: {
    parents: ["enterprise-ai"],
    submodules: ["ai-copilot", "ai-predictive", "ai-heatmaps", "ai-forecast", "ai-recommend", "ai-settings"]
  },
  Security: {
    parents: ["enterprise-security"],
    submodules: ["sec-users-enterprise", "sec-threat", "sec-soc", "sec-compliance", "sec-forensics"]
  },
  "System Admin": {
    parents: ["enterprise-control", "governance-hub", "system-config"],
    submodules: ["control-live-monitor", "control-system-config", "gov-laws-docs", "gov-templates"]
  },
  Portals: {
    parents: [
      "dashboard-enterprise", "dashboard-institution", "dashboard-moe", "dashboard-tsc",
      "dashboard-finance", "dashboard-hr", "dashboard-teacher", "dashboard-parent",
      "dashboard-bom", "dashboard-learner", "dashboard-support-staff", "dashboard-service-provider"
    ],
    submodules: []
  },
  "Enterprise Management": {
    parents: ["enterprise-registration", "enterprise-control", "enterprise-subscription"],
    submodules: ["reg-institution", "reg-registry", "reg-approval", "control-requests-enterprise", "sub-billing"]
  }
});

const HUB_MODULES = new Set([
  "laboratory-management",
  "library-management",
  "ict-management",
  "hostel-management",
  "transport-management",
  "attendance-ecosystem",
  "staff-workforce-management",
  "learner-attendance-management",
  "teacher-professional",
  "leave-recovery-hub",
  "procurement-hub",
  "vacancies-hub",
  "assignments-hub",
  "admission",
  "misconduct-track",
  "enterprise-registration",
  "enterprise-security",
  "parent-management",
  "reporting-centre",
  "stores-inventory-management",
  "event-management",
  "hr-staff-hub",
  "system-config"
]);

const PLACEHOLDER_PARENTS = new Set([
  "enterprise-control",
  "enterprise-subscription",
  "enterprise-ai",
  "enterprise-cloud",
  "governance-hub"
]);

function readDashboardSource() {
  try {
    return fs.readFileSync(DASHBOARD_JS, "utf8");
  } catch (err) {
    return "";
  }
}

function parseParentModules(source = "") {
  const block = source.match(/const ENTERPRISE_PARENT_MODULES\s*=\s*\[([\s\S]*?)\];/);
  if (!block) return [];
  const ids = [];
  const re = /\{\s*id:\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(block[1]))) ids.push(m[1]);
  return ids;
}

function parseSidebarSubmodules(source = "") {
  const block = source.match(/const SIDEBAR_SUBMODULES\s*=\s*\{([\s\S]*?)\n\};/);
  if (!block) return {};
  const out = {};
  const parentRe = /(?:"([^"]+)"|([a-zA-Z][\w-]*))\s*:\s*\[/g;
  let pm;
  const body = block[1];
  while ((pm = parentRe.exec(body))) {
    const parentId = pm[1] || pm[2];
    const start = pm.index + pm[0].length;
    let depth = 1;
    let i = start;
    while (i < body.length && depth > 0) {
      if (body[i] === "[") depth += 1;
      if (body[i] === "]") depth -= 1;
      i += 1;
    }
    const chunk = body.slice(start, i - 1);
    const subs = [];
    const subRe = /\{\s*id:\s*"([^"]+)"/g;
    let sm;
    while ((sm = subRe.exec(chunk))) subs.push(sm[1]);
    out[parentId] = subs;
  }
  return out;
}

function getInventory() {
  const source = readDashboardSource();
  const parents = parseParentModules(source);
  const submodulesByParent = parseSidebarSubmodules(source);
  const modules = parents.map((id) => ({
    id,
    submodules: submodulesByParent[id] || [],
    submoduleCount: (submodulesByParent[id] || []).length,
    hubType: resolveHubType(id)
  }));
  const totalSubmodules = modules.reduce((n, m) => n + m.submoduleCount, 0);
  return {
    generatedAt: new Date().toISOString(),
    parentCount: parents.length,
    submoduleCount: totalSubmodules,
    modules
  };
}

function resolveHubType(moduleId) {
  if (HUB_MODULES.has(moduleId)) return "hub";
  if (PLACEHOLDER_PARENTS.has(moduleId)) return "placeholder";
  if (["system-cbc-editor", "system-academic-engine"].includes(moduleId)) return "engine-registry";
  if (moduleId.startsWith("dashboard-")) return "dashboard-scope";
  return "crud-or-inline";
}

function getGaps() {
  const inventory = getInventory();
  const presentParents = new Set(inventory.modules.map((m) => m.id));
  const presentSubIds = new Set();
  inventory.modules.forEach((m) => (m.submodules || []).forEach((s) => presentSubIds.add(s)));

  const gaps = [];
  Object.entries(DIRECTIVE_MODULES).forEach(([directive, spec]) => {
    const missingParents = (spec.parents || []).filter((p) => !presentParents.has(p));
    const missingSubmodules = (spec.submodules || []).filter((s) => !presentSubIds.has(s));
    if (missingParents.length || missingSubmodules.length) {
      gaps.push({
        directive,
        missingParents,
        missingSubmodules,
        missingParentCount: missingParents.length,
        missingSubmoduleCount: missingSubmodules.length
      });
    }
  });

  const totalMissingParents = gaps.reduce((n, g) => n + g.missingParentCount, 0);
  const totalMissingSubmodules = gaps.reduce((n, g) => n + g.missingSubmoduleCount, 0);

  return {
    generatedAt: new Date().toISOString(),
    directiveCount: Object.keys(DIRECTIVE_MODULES).length,
    gapDirectiveCount: gaps.length,
    totalMissingParents,
    totalMissingSubmodules,
    totalGaps: totalMissingParents + totalMissingSubmodules,
    gaps
  };
}

function getHealth() {
  const inventory = getInventory();
  const withHub = inventory.modules.filter((m) => m.hubType === "hub").length;
  const withPlaceholder = inventory.modules.filter((m) => m.hubType === "placeholder").length;
  const withEngine = inventory.modules.filter((m) => m.hubType === "engine-registry").length;
  const dashboards = inventory.modules.filter((m) => m.hubType === "dashboard-scope").length;
  const other = inventory.modules.length - withHub - withPlaceholder - withEngine - dashboards;
  const hubPct = inventory.parentCount
    ? Math.round((withHub / inventory.parentCount) * 100)
    : 0;

  return {
    generatedAt: new Date().toISOString(),
    parentCount: inventory.parentCount,
    submoduleCount: inventory.submoduleCount,
    modulesWithHub: withHub,
    modulesWithPlaceholder: withPlaceholder,
    modulesWithEngineRegistry: withEngine,
    dashboardScopes: dashboards,
    otherModules: other,
    hubCoveragePct: hubPct,
    healthy: withPlaceholder <= 5,
    modules: inventory.modules.map((m) => ({
      id: m.id,
      hubType: m.hubType,
      submoduleCount: m.submoduleCount
    }))
  };
}

module.exports = {
  DIRECTIVE_MODULES,
  HUB_MODULES,
  getInventory,
  getGaps,
  getHealth,
  parseParentModules,
  parseSidebarSubmodules
};
