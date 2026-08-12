"use strict";

const { ROLES } = require("./constants");

/**
 * Institution leadership inherits the union of module keys granted to ANY user at the
 * institution (module_access_grants + ACCESS overrides). Enterprise/SSD-only modules stay
 * hidden via INSTITUTION_FORBIDDEN_* sets and SUPER_SYSTEM_DEVELOPER_ONLY keys in app.js.
 */
const INSTITUTION_LEADERSHIP_ROLES = new Set([
  ROLES.HEAD_OF_INSTITUTION,
  ROLES.HEAD_OF_INSTITUTION_2,
  ROLES.DEPUTY_HEAD_OF_INSTITUTION,
  ROLES.ADMIN
]);

/** Examination leadership — full examination stack including moderation and merit. */
const EXAMINATION_LEADERSHIP_ROLES = new Set([
  ROLES.DIRECTOR_OF_STUDIES,
  ROLES.EXAMINATION_OFFICER
]);

/** Institution admins who always receive the full examination stack (moderation, merit, etc.). */
const INSTITUTION_EXAM_PRIVILEGE_ROLES = new Set([
  ROLES.HEAD_OF_INSTITUTION,
  ROLES.HEAD_OF_INSTITUTION_2,
  ROLES.DEPUTY_HEAD_OF_INSTITUTION,
  ROLES.ADMIN,
  ROLES.ICT_MANAGER
]);

const EXAMINATION_STACK_MODULE_KEYS = new Set([
  "cbc-curriculum-editor",
  "academic-exams",
  "academic-marks",
  "exam-entry",
  "exam-moderation",
  "exam-generation",
  "exam-database",
  "exam-scripts",
  "assessment-reports",
  "progress-reports",
  "gradebook",
  "assessment-tracking",
  "exam-analytics",
  "exam-archives"
]);

/** Institution leaders who may open Access Management (unblock users, reset credentials). */
const INSTITUTION_ACCESS_MANAGEMENT_ROLES = new Set([
  ROLES.HEAD_OF_INSTITUTION,
  ROLES.HEAD_OF_INSTITUTION_2,
  ROLES.DEPUTY_HEAD_OF_INSTITUTION,
  ROLES.ADMIN,
  ROLES.ICT_MANAGER
]);

const INSTITUTION_ACCESS_MANAGEMENT_MODULE_KEYS = new Set([
  "access-control",
  "security-audit",
  "security-login-audit",
  "control-requests",
  "register-center",
  "institutions-users-registry"
]);

/** Roles that are not subject to institution module hiding (platform / national portals). */
const PLATFORM_EXEMPT_ROLES = new Set([
  ROLES.SUPER_SYSTEM_DEVELOPER,
  ROLES.SYSTEM_DEVELOPER,
  ROLES.MOD,
  ROLES.TSC
]);

/** Parent modules institutions must never see — even if rights are granted. */
const INSTITUTION_FORBIDDEN_PARENT_IDS = new Set([
  "dashboard-enterprise",
  "dashboard-moe",
  "dashboard-tsc",
  "enterprise-security",
  "enterprise-control",
  "enterprise-ai",
  "enterprise-cloud",
  "system-config",
  "enterprise-subscription",
  "attendance-ecosystem",
  "system-demo-data",
  "reporting-centre",
  "stores-inventory-management",
  "institutional-enhancement-hub",
  "enterprise-institution-registration"
]);

/** Submodule ids institutions must never see. */
const INSTITUTION_FORBIDDEN_SUBMODULE_IDS = new Set([
  "sec-users",
  "sec-users-enterprise",
  "sec-users-institution",
  "sec-auth-enterprise",
  "sec-auth-institution",
  "sec-credentials",
  "sec-username-reset-enterprise",
  "sec-account-reset-enterprise",
  "sec-audit",
  "sec-dashboard",
  "sec-threat-engine",
  "sec-compliance",
  "sec-backup",
  "sec-threat",
  "sec-session",
  "sec-intrusion",
  "sec-login-logs",
  "sec-demo-data",
  "sec-threat",
  "sec-session-enterprise",
  "sec-intrusion",
  "sec-access-issues-enterprise",
  "sec-demo-data",
  "sec-sms-config",
  "sec-soc",
  "sec-threat-intel",
  "sec-emergency-response",
  "sec-lockdown",
  "sec-freeze",
  "sec-backup-recovery",
  "sec-disaster-recovery",
  "sec-forensics",
  "sec-compliance",
  "sec-bcp",
  "sec-self-healing",
  "arch-recycle-enterprise",
  "arch-historical",
  "arch-deleted",
  "arch-permanent",
  "arch-backup",
  "reg-institution",
  "reg-developers",
  "reg-moe-tsc",
  "reg-hoi-admin",
  "reg-registry-enterprise",
  "reg-upgrade",
  "reg-uploads",
  "reg-approval",
  "finance-billing",
  "finance-invoicing",
  "sub-billing",
  "sub-free",
  "sub-premium",
  "sub-enterprise",
  "sub-renewal",
  "control-requests-enterprise",
  "control-live-monitor",
  "control-ai-monitor",
  "control-api",
  "control-analytics",
  "control-system-config",
  "control-seo-discoverability",
  "control-self-healing-intelligence",
  "control-error-resolution",
  "cloud-api",
  "cloud-openai",
  "cloud-sms",
  "cloud-email",
  "cloud-backup",
  "cloud-sync",
  "cloud-tokens",
  "ai-copilot",
  "ai-predictive",
  "ai-heatmaps",
  "ai-forecast",
  "ai-recommend",
  "ai-settings"
]);

/** Canonical module keys institutions must never receive — even via overrides/grants. */
const INSTITUTION_FORBIDDEN_MODULE_KEYS = new Set([
  "system-config",
  "ai-settings",
  "system-backup",
  "register-institution",
  "access-control",
  "security-audit",
  "security-login-audit"
]);

/** Finance UI focuses institutions cannot open (billing/licensing). */
const INSTITUTION_FORBIDDEN_FINANCE_FOCUSES = new Set(["billing", "invoicing", "subscription", "licensing"]);

/** Tables whose list endpoints must not be capped (learners, staff, users, etc.). */
const UNLIMITED_PEOPLE_REGISTRY_TABLES = new Set([
  "learners",
  "users",
  "teacher_profiles",
  "non_teaching_staff_profiles",
  "bom_profiles",
  "welfare_members",
  "service_provider_profiles"
]);

const UNLIMITED_LIST_MAX = Number.MAX_SAFE_INTEGER;

function normalizePolicyRole(role = "") {
  let base = String(role || "")
    .trim()
    .toUpperCase()
    .replace(/[\s/\-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  const aliases = {
    DIRECTOR_OF_STUDY: ROLES.DIRECTOR_OF_STUDIES,
    DOS: ROLES.DIRECTOR_OF_STUDIES,
    DOS_EXAM_OFFICER: ROLES.DIRECTOR_OF_STUDIES,
    EXAM_OFFICER: ROLES.EXAMINATION_OFFICER
  };
  if (aliases[base]) return aliases[base];
  if (base.includes("DIRECTOR") && base.includes("STUD")) return ROLES.DIRECTOR_OF_STUDIES;
  return base;
}

function isPlatformExemptRole(role = "") {
  return PLATFORM_EXEMPT_ROLES.has(normalizePolicyRole(role));
}

function isInstitutionScopedActor(role = "") {
  const normalized = normalizePolicyRole(role);
  if (!normalized) return false;
  return !isPlatformExemptRole(normalized);
}

function isInstitutionAccessManagementRole(role = "") {
  return INSTITUTION_ACCESS_MANAGEMENT_ROLES.has(normalizePolicyRole(role));
}

function isInstitutionAccessManagementModuleKey(moduleKey = "") {
  return INSTITUTION_ACCESS_MANAGEMENT_MODULE_KEYS.has(String(moduleKey || "").trim());
}

function isInstitutionLeadershipRole(role = "") {
  return INSTITUTION_LEADERSHIP_ROLES.has(normalizePolicyRole(role));
}

function isExaminationLeadershipRole(role = "") {
  return EXAMINATION_LEADERSHIP_ROLES.has(normalizePolicyRole(role));
}

function isInstitutionExamPrivilegeRole(role = "") {
  return INSTITUTION_EXAM_PRIVILEGE_ROLES.has(normalizePolicyRole(role));
}

function hasFullExaminationStackAccess(role = "") {
  return isExaminationLeadershipRole(role) || isInstitutionExamPrivilegeRole(role);
}

function isExaminationStackModuleKey(moduleKey = "") {
  return EXAMINATION_STACK_MODULE_KEYS.has(String(moduleKey || "").trim());
}

function isInstitutionForbiddenParentId(parentId = "") {
  return INSTITUTION_FORBIDDEN_PARENT_IDS.has(String(parentId || "").trim());
}

function isInstitutionForbiddenSubmoduleId(submoduleId = "") {
  return INSTITUTION_FORBIDDEN_SUBMODULE_IDS.has(String(submoduleId || "").trim());
}

function isInstitutionForbiddenModuleKey(moduleKey = "") {
  const key = String(moduleKey || "").trim();
  if (!key) return false;
  return INSTITUTION_FORBIDDEN_MODULE_KEYS.has(key);
}

function isInstitutionForbiddenRightsKey(rightsKey = "", parentKey = "") {
  const key = String(rightsKey || "").trim();
  const parent = String(parentKey || "").trim();
  if (!key) return false;
  if (isInstitutionForbiddenParentId(key) || isInstitutionForbiddenParentId(parent)) return true;
  if (isInstitutionForbiddenSubmoduleId(key)) return true;
  if (isInstitutionForbiddenModuleKey(key)) return true;
  if (key === "enterprise-subscription" || parent === "enterprise-subscription") return true;
  if (key.startsWith("control-") || parent === "enterprise-control") return true;
  if (key.startsWith("cloud-") || parent === "enterprise-cloud") return true;
  if (key.startsWith("ai-") && parent === "enterprise-ai") return true;
  if (key.startsWith("sub-") && parent === "enterprise-subscription") return true;
  if (key === "finance-billing" || key === "finance-invoicing") return true;
  return false;
}

function isInstitutionSecurityModuleKey(moduleKey = "") {
  const key = String(moduleKey || "").trim();
  if (!key) return false;
  if (key === "access-control" || key === "security-audit" || key === "security-login-audit") {
    return true;
  }
  if (key.startsWith("sec-") || key.startsWith("security-")) return true;
  return false;
}

function isModuleAccessForbiddenForInstitutionUser(user = {}, moduleKey = "") {
  if (!user?.id) return false;
  if (!isInstitutionScopedActor(user.role)) return false;
  if (isInstitutionAccessManagementRole(user.role) && isInstitutionAccessManagementModuleKey(moduleKey)) {
    return false;
  }
  if (isInstitutionForbiddenModuleKey(moduleKey)) return true;
  if (isInstitutionSecurityModuleKey(moduleKey)) return true;
  return false;
}

function isPeopleRegistryTable(tableName = "") {
  return UNLIMITED_PEOPLE_REGISTRY_TABLES.has(String(tableName || "").trim());
}

function getUnlimitedListMax() {
  return UNLIMITED_LIST_MAX;
}

function getClientPolicySnapshot() {
  return {
    forbiddenParentIds: Array.from(INSTITUTION_FORBIDDEN_PARENT_IDS),
    forbiddenSubmoduleIds: Array.from(INSTITUTION_FORBIDDEN_SUBMODULE_IDS),
    forbiddenModuleKeys: Array.from(INSTITUTION_FORBIDDEN_MODULE_KEYS),
    forbiddenFinanceFocuses: Array.from(INSTITUTION_FORBIDDEN_FINANCE_FOCUSES),
    unlimitedPeopleTables: Array.from(UNLIMITED_PEOPLE_REGISTRY_TABLES)
  };
}

module.exports = {
  INSTITUTION_LEADERSHIP_ROLES,
  EXAMINATION_LEADERSHIP_ROLES,
  INSTITUTION_EXAM_PRIVILEGE_ROLES,
  EXAMINATION_STACK_MODULE_KEYS,
  PLATFORM_EXEMPT_ROLES,
  INSTITUTION_FORBIDDEN_PARENT_IDS,
  INSTITUTION_FORBIDDEN_SUBMODULE_IDS,
  INSTITUTION_FORBIDDEN_MODULE_KEYS,
  INSTITUTION_FORBIDDEN_FINANCE_FOCUSES,
  UNLIMITED_PEOPLE_REGISTRY_TABLES,
  UNLIMITED_LIST_MAX,
  normalizePolicyRole,
  isPlatformExemptRole,
  isInstitutionScopedActor,
  isInstitutionLeadershipRole,
  isExaminationLeadershipRole,
  isInstitutionExamPrivilegeRole,
  hasFullExaminationStackAccess,
  isExaminationStackModuleKey,
  isInstitutionAccessManagementRole,
  isInstitutionAccessManagementModuleKey,
  isInstitutionForbiddenParentId,
  isInstitutionForbiddenSubmoduleId,
  isInstitutionForbiddenModuleKey,
  isInstitutionForbiddenRightsKey,
  isInstitutionSecurityModuleKey,
  isModuleAccessForbiddenForInstitutionUser,
  isPeopleRegistryTable,
  getUnlimitedListMax,
  getClientPolicySnapshot
};
