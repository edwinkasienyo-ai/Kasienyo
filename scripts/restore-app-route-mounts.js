"use strict";
/**
 * Restore IMIS route mounts truncated by disk/git corruption.
 * Removes premature API 404 handler and appends modular route registrations.
 */
const fs = require("fs");
const path = require("path");

const appPath = path.join(__dirname, "..", "src", "app.js");
let src = fs.readFileSync(appPath, "utf8");

const early404 = `\r\napp.use((req, res, next) => {\r\n  if (String(req.path || "").startsWith("/api/")) {\r\n    return res.status(404).json({ error: "API endpoint not found." });\r\n  }\r\n  return next();\r\n});\r\n\r\napp.use((req, res, next) => {\r\n  if (req.method !== "GET") {\r\n    return next();\r\n  }\r\n  return res.status(404).sendFile(path.join(process.cwd(), "public", "404.html"));\r\n});\r\n`;

if (src.includes(early404.trim())) {
  src = src.replace(early404, "\r\n");
  console.log("Removed premature API 404 handler.");
} else if (/API endpoint not found/.test(src) && src.includes('startsWith("/api/")')) {
  src = src.replace(
    /\r?\napp\.use\(\(req, res, next\) => \{\r?\n  if \(String\(req\.path \|\| ""\)\.startsWith\("\/api\/"\)\) \{\r?\n    return res\.status\(404\)\.json\(\{ error: "API endpoint not found\." \}\);\r?\n  \}\r?\n  return next\(\);\r?\n\}\);\r?\n\r?\napp\.use\(\(req, res, next\) => \{\r?\n  if \(req\.method !== "GET"\) \{\r?\n    return next\(\);\r?\n  \}\r?\n  return res\.status\(404\)\.sendFile\(path\.join\(process\.cwd\(\), "public", "404\.html"\)\);\r?\n\}\);\r?\n/,
    "\r\n"
  );
  console.log("Removed premature API 404 handler (regex).");
}

if (src.includes("Modular route registrations (restored after disk cleanup)")) {
  console.log("Route mounts already present — skipping.");
  process.exit(0);
}

const marker = "attachDashboardLiveRoutes(app";
let markerIdx = src.lastIndexOf(marker);
if (markerIdx < 0) {
  markerIdx = src.lastIndexOf("app.use((err, req, res, next) => {");
}
if (markerIdx < 0) {
  console.error("Final error handler not found.");
  process.exit(1);
}

const routeMounts = `
// === Modular route registrations (restored after disk cleanup) ===
try {
  const mountExamEngineStubs = require("../routes/exam-engine");
  mountExamEngineStubs(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (stubErr) {
  console.warn("Exam engine stub routes not mounted:", stubErr.message);
}

try {
  const { ensureExamPhaseTables } = require("./services/examPhaseTablesService");
  ensureExamPhaseTables(query).catch((err) => {
    console.warn("Exam phase 2-6 schema migration skipped:", err.message);
  });
  const phaseRouteMounts = [
    { mount: require("../routes/exam-planning").mountExamPlanningRoutes },
    { mount: require("../routes/exam-registration").mountExamRegistrationRoutes },
    { mount: require("../routes/exam-marking").mountExamMarkingRoutes },
    { mount: require("../routes/exam-creation-extended").mountExamCreationExtendedRoutes },
    { mount: require("../routes/exam-results").mountExamResultsRoutes },
    { mount: require("../routes/exam-cbc").mountExamCbcRoutes },
    { mount: require("../routes/exam-analytics").mountExamAnalyticsRoutes },
    { mount: require("../routes/exam-ai").mountExamAiRoutes },
    { mount: require("../routes/exam-comm").mountExamCommRoutes },
    { mount: require("../routes/exam-archives").mountExamArchivesRoutes }
  ];
  const phaseDeps = {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  };
  phaseRouteMounts.forEach(({ mount }) => {
    try {
      mount(app, phaseDeps);
    } catch (phaseMountErr) {
      console.warn("Exam phase route mount failed:", phaseMountErr.message);
    }
  });
} catch (phaseErr) {
  console.warn("Exam phase 2-6 routes not mounted:", phaseErr.message);
}

try {
  const { mountCurriculumRoutes } = require("../routes/exam-planning");
  mountCurriculumRoutes(app, {
    auth,
    asyncHandler,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
  console.log("[IIMS] Curriculum Design API mounted at /api/exam-engine/planning/curriculum/* and /api/exam-engine/curriculum-design/*");
} catch (curriculumMountErr) {
  console.warn("[IIMS] Curriculum Design API mount failed:", curriculumMountErr.message);
}

try {
  const { mountAcademicCurriculumEngine } = require("../routes/academic-curriculum-engine");
  mountAcademicCurriculumEngine(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    resolvePlatformServiceInstitutionScope
  });
} catch (curErr) {
  console.warn("Academic curriculum engine not mounted:", curErr.message);
}

try {
  const { mountDashboardIntelligence } = require("../routes/dashboard-intelligence");
  mountDashboardIntelligence(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    normalizeRole
  });
} catch (intelErr) {
  console.warn("Dashboard intelligence routes not mounted:", intelErr.message);
}

try {
  const { mountEnterprisePlatform } = require("../routes/enterprise-platform");
  mountEnterprisePlatform(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (entErr) {
  console.warn("Enterprise platform routes not mounted:", entErr.message);
}

try {
  const { mountGovernanceEngine } = require("../routes/governance-engine");
  mountGovernanceEngine(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (govErr) {
  console.warn("Governance engine routes not mounted:", govErr.message);
}

try {
  const { mountAttendanceIntelligence } = require("../routes/attendance-intelligence");
  mountAttendanceIntelligence(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    resolvePlatformServiceInstitutionScope
  });
} catch (attErr) {
  console.warn("Attendance intelligence routes not mounted:", attErr.message);
}

try {
  const { mountAttendanceEcosystem } = require("../routes/attendance-ecosystem");
  mountAttendanceEcosystem(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (attEcoErr) {
  console.warn("Attendance ecosystem routes not mounted:", attEcoErr.message);
}

try {
  const { ensureBiometricTables } = require("./services/biometricPlatformService");
  ensureBiometricTables(query).catch((err) => {
    console.warn("Biometric platform schema migration skipped:", err.message);
  });
  const { mountBiometricRoutes } = require("../routes/biometric");
  mountBiometricRoutes(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (bioErr) {
  console.warn("Biometric identity routes not mounted:", bioErr.message);
}

try {
  const { mountStaffWorkforceManagement } = require("../routes/staff-workforce-management");
  mountStaffWorkforceManagement(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (swfErr) {
  console.warn("Staff workforce management routes not mounted:", swfErr.message);
}

try {
  const { mountLearnerAttendanceManagement } = require("../routes/learner-attendance-management");
  mountLearnerAttendanceManagement(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (lamErr) {
  console.warn("Learner attendance management routes not mounted:", lamErr.message);
}

try {
  const { mountLessonAttendanceCompliance } = require("../routes/lesson-attendance-compliance");
  mountLessonAttendanceCompliance(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (lacErr) {
  console.warn("Lesson attendance compliance routes not mounted:", lacErr.message);
}

try {
  const { ensureAssignmentTables } = require("../routes/assignments");
  ensureAssignmentTables(query).catch((err) => {
    console.warn("Assignments schema migration skipped:", err.message);
  });
  const { mountAssignmentsHub } = require("../routes/assignments");
  mountAssignmentsHub(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (assignErr) {
  console.warn("Assignments hub routes not mounted:", assignErr.message);
}

try {
  const { ensurePdTables } = require("../routes/professional-documents-engine");
  ensurePdTables(query).catch((err) => {
    console.warn("Professional documents schema migration skipped:", err.message);
  });
  const { mountProfessionalDocumentsEngine } = require("../routes/professional-documents-engine");
  mountProfessionalDocumentsEngine(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (pdErr) {
  console.warn("Professional documents engine routes not mounted:", pdErr.message);
}

try {
  const { mountLessonCoverageEngine } = require("../routes/lesson-coverage-engine");
  mountLessonCoverageEngine(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    resolvePlatformServiceInstitutionScope
  });
} catch (lcErr) {
  console.warn("Lesson coverage engine routes not mounted:", lcErr.message);
}

try {
  const { mountLessonClockEvents } = require("../routes/lesson-clock-events");
  mountLessonClockEvents(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    resolvePlatformServiceInstitutionScope
  });
} catch (lceErr) {
  console.warn("Lesson clock events routes not mounted:", lceErr.message);
}

try {
  const { mountPortalAccess } = require("../routes/portal-access");
  mountPortalAccess(app, { auth, asyncHandler, enforceRole, ROLES, query });
} catch (portalAccessErr) {
  console.warn("Portal access routes not mounted:", portalAccessErr.message);
}

try {
  const { mountUserProfileRegistration } = require("../routes/user-profile-registration");
  mountUserProfileRegistration(app, { auth, asyncHandler, enforceRole, ROLES });
} catch (profileRegErr) {
  console.warn("User profile registration routes not mounted:", profileRegErr.message);
}

try {
  const { mountLeaveRecovery } = require("../routes/leave-recovery");
  mountLeaveRecovery(app, { auth, asyncHandler, enforceRole, ROLES });
} catch (leaveRecoveryErr) {
  console.warn("Leave recovery routes not mounted:", leaveRecoveryErr.message);
}

try {
  const { mountImisModuleAudit } = require("../routes/imis-module-audit");
  mountImisModuleAudit(app, { auth, asyncHandler });
} catch (auditErr) {
  console.warn("IMIS module audit routes not mounted:", auditErr.message);
}

try {
  const { mountImisModuleGap } = require("../routes/imis-module-gap");
  mountImisModuleGap(app, { auth, asyncHandler });
} catch (gapErr) {
  console.warn("IMIS module gap routes not mounted:", gapErr.message);
}

try {
  const { ensureLabTables } = require("../routes/laboratory-management");
  ensureLabTables(query).catch((err) => {
    console.warn("Laboratory schema migration skipped:", err.message);
  });
  const { mountLaboratoryManagement } = require("../routes/laboratory-management");
  mountLaboratoryManagement(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (labErr) {
  console.warn("Laboratory management routes not mounted:", labErr.message);
}

try {
  const { mountSmsConfig } = require("../routes/sms-config");
  mountSmsConfig(app, { auth, asyncHandler, enforceRole, ROLES });
} catch (smsErr) {
  console.warn("SMS config routes not mounted:", smsErr.message);
}

try {
  const { mountSecurityEmergency } = require("../routes/security-emergency");
  mountSecurityEmergency(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (secErr) {
  console.warn("Security emergency routes not mounted:", secErr.message);
}

try {
  const { mountSeoDiscoverability } = require("../routes/seo-discoverability");
  mountSeoDiscoverability(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (seoErr) {
  console.warn("SEO discoverability routes not mounted:", seoErr.message);
}

try {
  const { mountSelfHealing } = require("../routes/self-healing");
  mountSelfHealing(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (healErr) {
  console.warn("Self-healing routes not mounted:", healErr.message);
}

try {
  const { mountContentManagementRoutes } = require("../routes/content-management");
  mountContentManagementRoutes(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    cleanValue,
    resolvePlatformServiceInstitutionScope
  });
} catch (cmErr) {
  console.warn("Content management routes not mounted:", cmErr.message);
}

try {
  const { mountSecurityUsersRoutes } = require("../routes/security-users");
  mountSecurityUsersRoutes(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforceRole,
    MODULE_KEYS,
    query,
    auditLog,
    cleanValue,
    cleanOptionalValue,
    parseStoredJson,
    normalizeRole,
    normalizeDateTime,
    hasInstitutionScopeAccess,
    isSuperSystemDeveloperRole,
    hashPassword,
    generateStrongPassword,
    requireStrongPassword,
    ROLES
  });
} catch (secUsersErr) {
  console.warn("Security users routes not mounted:", secUsersErr.message);
}

try {
  const { mountAdmissionExtRoutes } = require("../routes/admission-ext");
  mountAdmissionExtRoutes(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (admExtErr) {
  console.warn("Admission extension routes not mounted:", admExtErr.message);
}

try {
  const { mountExamWorkflowPipelineRoutes } = require("../routes/exam-workflow-pipeline");
  mountExamWorkflowPipelineRoutes(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (wfErr) {
  console.warn("Exam workflow pipeline routes not mounted:", wfErr.message);
}

try {
  const { mountLearnersProgressionRoutes } = require("../routes/learners-progression");
  mountLearnersProgressionRoutes(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    query,
    auditLog,
    resolvePlatformServiceInstitutionScope
  });
} catch (progErr) {
  console.warn("Learners progression routes not mounted:", progErr.message);
}

try {
  const { mountSystemConfigRoutes } = require("../routes/system-config");
  mountSystemConfigRoutes(app, {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforceRole,
    MODULE_KEYS,
    query,
    auditLog,
    ROLES
  });
} catch (cfgErr) {
  console.warn("System config routes not mounted:", cfgErr.message);
}

// API 404 — must stay after every /api/* route registration.
app.use((req, res, next) => {
  if (String(req.path || "").startsWith("/api/")) {
    return res.status(404).json({ error: "API endpoint not found." });
  }
  return next();
});

app.use((req, res, next) => {
  if (req.method !== "GET") {
    return next();
  }
  return res.status(404).sendFile(path.join(process.cwd(), "public", "404.html"));
});

`;

src = src.slice(0, markerIdx) + routeMounts + src.slice(markerIdx);
fs.writeFileSync(appPath, src, "utf8");
console.log("Patched", appPath, "— removed early 404, appended", routeMounts.split("\n").length, "lines of route mounts.");
