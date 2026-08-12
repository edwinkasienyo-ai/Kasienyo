"use strict";

const {
  MODULE_KEYS,
  PASSWORD_ROTATION_DAYS,
  PERMISSIONS,
  ROLES,
  archiveRecycleBinItem,
  assertInstitutionScopeAccess,
  asyncHandler,
  auditLog,
  auth,
  buildRecycleContextFromRequest,
  canManageAcrossInstitutions,
  cleanOptionalValue,
  cleanValue,
  dispatchCredentialNotice,
  enforceAnyModuleAccess,
  enforceModuleAccess,
  enforcePermission,
  enforceRole,
  ensureInstitutionUserSerialAssignments,
  ensureJoelOminoLearnerLinAssignments,
  generateStrongPassword,
  hasInstitutionScopeAccess,
  hashPassword,
  isSuperSystemDeveloperRole,
  normalizeDateTime,
  normalizeRole,
  parseStoredJson,
  publicWriteRateLimit,
  query,
  requireStrongPassword,
  resolveTenantInstitutionId,
  sendTransactionalEmail,
  sendTransactionalSms,
  validateUsername
} = require("./shared");

function registerModularRoutes(app) {
  // === Modular route registrations (restored after disk cleanup) ===
  try {
    const { registerRouteModuleGuards } = require("../middleware/routeModuleGuard");
    registerRouteModuleGuards(app, auth, enforceModuleAccess);
  } catch (guardErr) {
    console.warn("Route module guards not registered:", guardErr.message);
  }

  function resolvePlatformServiceInstitutionScope(user, requestedInstitutionId) {
    const requested = Number(requestedInstitutionId || 0);
    if (canManageAcrossInstitutions(user) && requested) return requested;
    return Number(user?.institution_id || 0) || null;
  }

  try {
    const mountExamEngineStubs = require("../../routes/exam-engine");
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
    const { mountExamResultDatabaseRoutes } = require("../../routes/exam-result-database");
    mountExamResultDatabaseRoutes(app, {
      auth,
      asyncHandler,
      enforceModuleAccess,
      enforceAnyModuleAccess,
      MODULE_KEYS,
      query,
      resolvePlatformServiceInstitutionScope,
      assertInstitutionScopeAccess
    });
    console.log("[IIMS] Exam result database API mounted at /api/exam-engine/result-database");
  } catch (rdbErr) {
    console.warn("Exam result database routes not mounted:", rdbErr.message);
  }

  try {
    const { ensureExamPhaseTables } = require("../services/examPhaseTablesService");
    ensureExamPhaseTables(query).catch((err) => {
      console.warn("Exam phase 2-6 schema migration skipped:", err.message);
    });
    const phaseRouteMounts = [
      { mount: require("../../routes/exam-planning").mountExamPlanningRoutes },
      { mount: require("../../routes/exam-registration").mountExamRegistrationRoutes },
      { mount: require("../../routes/exam-marking").mountExamMarkingRoutes },
      { mount: require("../../routes/exam-creation-extended").mountExamCreationExtendedRoutes },
      { mount: require("../../routes/exam-results").mountExamResultsRoutes },
      { mount: require("../../routes/exam-cbc").mountExamCbcRoutes },
      { mount: require("../../routes/exam-analytics").mountExamAnalyticsRoutes },
      { mount: require("../../routes/exam-ai").mountExamAiRoutes },
      { mount: require("../../routes/exam-comm").mountExamCommRoutes },
      { mount: require("../../routes/exam-archives").mountExamArchivesRoutes }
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
    const { mountCurriculumRoutes } = require("../../routes/exam-planning");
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
    const { mountAcademicCurriculumEngine } = require("../../routes/academic-curriculum-engine");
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
    const { mountDashboardIntelligence } = require("../../routes/dashboard-intelligence");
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
    const { mountAssessmentIntelligence } = require("../../routes/assessment-intelligence");
    mountAssessmentIntelligence(app, {
      auth,
      asyncHandler,
      enforceModuleAccess,
      enforcePermission,
      PERMISSIONS,
      MODULE_KEYS,
      query,
      resolvePlatformServiceInstitutionScope
    });
  } catch (aicErr) {
    console.warn("Assessment Intelligence routes not mounted:", aicErr.message);
  }

  try {
    const { mountAssessmentAcademicRoutes } = require("../../routes/assessment-academic-api");
    mountAssessmentAcademicRoutes(app, {
      auth,
      asyncHandler,
      enforceModuleAccess,
      enforceAnyModuleAccess,
      enforcePermission,
      PERMISSIONS,
      MODULE_KEYS,
      query,
      resolvePlatformServiceInstitutionScope
    });
    console.log("[IIMS] Assessment & Academic API mounted at /api/assessment-academic");
  } catch (aaErr) {
    console.warn("Assessment & Academic routes not mounted:", aaErr.message);
  }

  try {
    const { mountModuleSuspensionRoutes } = require("../../routes/module-suspension");
    mountModuleSuspensionRoutes(app, {
      auth,
      asyncHandler,
      query,
      enforceRole,
      resolvePlatformServiceInstitutionScope
    });
  } catch (msErr) {
    console.warn("Module suspension routes not mounted:", msErr.message);
  }

  try {
    const { mountEnterpriseHealthRoutes } = require("../../routes/enterprise-health");
    mountEnterpriseHealthRoutes(app, { auth, asyncHandler, query, normalizeRole });
  } catch (entErr) {
    console.warn("Enterprise health routes not mounted:", entErr.message);
  }

  try {
    const { mountNationalCommunicationRoutes } = require("../../routes/national-communication");
    mountNationalCommunicationRoutes(app, {
      query,
      sendTransactionalEmail,
      sendTransactionalSms
    });
  } catch (commErr) {
    console.warn("National communication routes not mounted:", commErr.message);
  }

  try {
    const { mountEnterprisePlatform } = require("../../routes/enterprise-platform");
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
    const { mountGovernanceEngine } = require("../../routes/governance-engine");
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
    const { mountAttendanceIntelligence } = require("../../routes/attendance-intelligence");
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
    const { mountAttendanceEcosystem } = require("../../routes/attendance-ecosystem");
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
    const { ensureBiometricTables } = require("../services/biometricPlatformService");
    ensureBiometricTables(query).catch((err) => {
      console.warn("Biometric platform schema migration skipped:", err.message);
    });
    const { mountBiometricRoutes } = require("../../routes/biometric");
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
    const { mountStaffWorkforceManagement } = require("../../routes/staff-workforce-management");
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
    const { mountLearnerAttendanceManagement } = require("../../routes/learner-attendance-management");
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
    const { mountLessonAttendanceCompliance } = require("../../routes/lesson-attendance-compliance");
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
    const { ensureAssignmentTables } = require("../../routes/assignments");
    ensureAssignmentTables(query).catch((err) => {
      console.warn("Assignments schema migration skipped:", err.message);
    });
    const { mountAssignmentsHub } = require("../../routes/assignments");
    mountAssignmentsHub(app, {
      auth,
      asyncHandler,
      enforceRole,
      ROLES,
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
    const { mountVacanciesHub } = require("../../routes/vacancies-hub");
    mountVacanciesHub(app, { auth, asyncHandler, query, auditLog });
  } catch (vacErr) {
    console.warn("Vacancies hub routes not mounted:", vacErr.message);
  }

  try {
    const { mountDocumentTemplatesHub } = require("../../routes/document-templates-hub");
    mountDocumentTemplatesHub(app, {
      auth,
      asyncHandler,
      query
    });
  } catch (tplHubErr) {
    console.warn("Document templates hub routes not mounted:", tplHubErr.message);
  }

  try {
    const { ensurePdTables } = require("../../routes/professional-documents-engine");
    ensurePdTables(query).catch((err) => {
      console.warn("Professional documents schema migration skipped:", err.message);
    });
    const { mountProfessionalDocumentsEngine } = require("../../routes/professional-documents-engine");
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
    const { mountLessonCoverageEngine } = require("../../routes/lesson-coverage-engine");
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
    const { mountLessonClockEvents } = require("../../routes/lesson-clock-events");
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
    const { mountPortalAccess } = require("../../routes/portal-access");
    mountPortalAccess(app, { auth, asyncHandler, enforceRole, ROLES, query });
  } catch (portalAccessErr) {
    console.warn("Portal access routes not mounted:", portalAccessErr.message);
  }

  app.runStartupMaintenance = async () => {
    await ensureInstitutionUserSerialAssignments();
    await ensureJoelOminoLearnerLinAssignments();
  };

  try {
    const { mountUserProfileRegistration } = require("../../routes/user-profile-registration");
    mountUserProfileRegistration(app, { auth, asyncHandler, enforceRole, ROLES });
  } catch (profileRegErr) {
    console.warn("User profile registration routes not mounted:", profileRegErr.message);
  }

  try {
    const { mountLeaveRecovery } = require("../../routes/leave-recovery");
    mountLeaveRecovery(app, { auth, asyncHandler, enforceRole, ROLES });
  } catch (leaveRecoveryErr) {
    console.warn("Leave recovery routes not mounted:", leaveRecoveryErr.message);
  }

  try {
    const { mountImisModuleAudit } = require("../../routes/imis-module-audit");
    mountImisModuleAudit(app, { auth, asyncHandler });
  } catch (auditErr) {
    console.warn("IMIS module audit routes not mounted:", auditErr.message);
  }

  try {
    const { mountImisModuleGap } = require("../../routes/imis-module-gap");
    mountImisModuleGap(app, { auth, asyncHandler });
  } catch (gapErr) {
    console.warn("IMIS module gap routes not mounted:", gapErr.message);
  }

  try {
    const { ensureLabTables } = require("../../routes/laboratory-management");
    ensureLabTables(query).catch((err) => {
      console.warn("Laboratory schema migration skipped:", err.message);
    });
    const { mountLaboratoryManagement } = require("../../routes/laboratory-management");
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
    const { mountLessonReminders } = require("../../routes/lesson-reminders");
    mountLessonReminders(app, {
      auth,
      asyncHandler,
      enforceRole,
      query,
      auditLog,
      resolvePlatformServiceInstitutionScope
    });
  } catch (lessonReminderErr) {
    console.warn("Lesson reminder routes not mounted:", lessonReminderErr.message);
  }

  try {
    const { mountIctDutyDevotionRoutes } = require("../../routes/ict-duty-devotion");
    mountIctDutyDevotionRoutes(app, {
      auth,
      asyncHandler,
      enforceModuleAccess,
      MODULE_KEYS,
      query,
      resolvePlatformServiceInstitutionScope
    });
  } catch (ictDutyErr) {
    console.warn("ICT duty/devotion routes not mounted:", ictDutyErr.message);
  }

  try {
    const { mountInstitutionCommandCenterRoutes } = require("../../routes/institution-command-center");
    mountInstitutionCommandCenterRoutes(app, {
      auth,
      asyncHandler,
      enforceModuleAccess,
      MODULE_KEYS,
      query,
      resolvePlatformServiceInstitutionScope
    });
  } catch (iccErr) {
    console.warn("Institution command center routes not mounted:", iccErr.message);
  }

  try {
    const { mountInstitutionApplicationsRoutes } = require("../../routes/institution-applications");
    mountInstitutionApplicationsRoutes(app, {
      auth,
      asyncHandler,
      query,
      enforceRole,
      ROLES
    });
  } catch (instAppErr) {
    console.warn("Institution applications routes not mounted:", instAppErr.message);
  }

  try {
    const { mountInstitutionProfileRoutes } = require("../../routes/institution-profile");
    mountInstitutionProfileRoutes(app, {
      auth,
      asyncHandler,
      query,
      auditLog,
      resolvePlatformServiceInstitutionScope
    });
  } catch (instProfileErr) {
    console.warn("Institution profile routes not mounted:", instProfileErr.message);
  }

  try {
    const { mountDashboardApiRoutes } = require("../../routes/dashboard-api");
    mountDashboardApiRoutes(app, {
      auth,
      asyncHandler,
      query,
      enforceModuleAccess,
      MODULE_KEYS,
      resolvePlatformServiceInstitutionScope
    });
  } catch (dashApiErr) {
    console.warn("Dashboard API routes not mounted:", dashApiErr.message);
  }

  try {
    const { mountStaffAppraisal } = require("../../routes/staff-appraisal");
    mountStaffAppraisal(app, { auth, asyncHandler, query, auditLog });
  } catch (apprErr) {
    console.warn("Staff appraisal routes not mounted:", apprErr.message);
  }

  try {
    const { mountDeploymentCenterRoutes } = require("../../routes/deployment-center");
    mountDeploymentCenterRoutes(app, { auth, asyncHandler, enforceRole, ROLES });
  } catch (deployErr) {
    console.warn("Deployment center routes not mounted:", deployErr.message);
  }

  try {
    const { mountSmsConfig } = require("../../routes/sms-config");
    mountSmsConfig(app, { auth, asyncHandler, enforceRole, ROLES });
  } catch (smsErr) {
    console.warn("SMS config routes not mounted:", smsErr.message);
  }

  try {
    const { mountSecurityEmergency } = require("../../routes/security-emergency");
    mountSecurityEmergency(app, {
      auth,
      asyncHandler,
      enforceRole,
      ROLES,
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
    const { mountSecurityModuleV527 } = require("../../routes/security-module-v527");
    mountSecurityModuleV527(app, {
      auth,
      asyncHandler,
      enforceRole,
      ROLES,
      query
    });
  } catch (secV527Err) {
    console.warn("Security module v527 routes not mounted:", secV527Err.message);
  }

  try {
    const { mountJoelOminoExamRoutes } = require("../../routes/joel-omino-exam");
    mountJoelOminoExamRoutes(app, { auth, asyncHandler, query });
  } catch (joelExamErr) {
    console.warn("Joel Omino exam routes not mounted:", joelExamErr.message);
  }

  try {
    const { mountSeoDiscoverability } = require("../../routes/seo-discoverability");
    mountSeoDiscoverability(app, {
      auth,
      asyncHandler,
      enforceRole,
      ROLES,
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
    const { mountSelfHealing } = require("../../routes/self-healing");
    mountSelfHealing(app, {
      auth,
      asyncHandler,
      enforceRole,
      ROLES,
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
    const { mountContentManagementRoutes } = require("../../routes/content-management");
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
    const { mountSecurityUsersRoutes } = require("../../routes/security-users");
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
      dispatchCredentialNotice,
      PASSWORD_ROTATION_DAYS,
      validateUsername,
      assertInstitutionScopeAccess,
      resolveTenantInstitutionId,
      ROLES
    });
  } catch (secUsersErr) {
    console.warn("Security users routes not mounted:", secUsersErr.message);
  }

  try {
    const { mountMisconductRoutes } = require("../../routes/misconduct");
    mountMisconductRoutes(app, {
      auth,
      asyncHandler,
      query,
      cleanValue,
      cleanOptionalValue,
      resolveTenantInstitutionId,
      isSuperSystemDeveloperRole,
      assertInstitutionScopeAccess
    });
  } catch (misconductErr) {
    console.warn("Misconduct routes not mounted:", misconductErr.message);
  }

  try {
    const { mountAdmissionExtRoutes } = require("../../routes/admission-ext");
    mountAdmissionExtRoutes(app, {
      auth,
      asyncHandler,
      enforceModuleAccess,
      enforceRole,
      enforcePermission,
      PERMISSIONS,
      MODULE_KEYS,
      query,
      auditLog,
      cleanValue,
      resolveTenantInstitutionId,
      assertInstitutionScopeAccess,
      isSuperSystemDeveloperRole,
      parseStoredJson,
      ROLES
    });
  } catch (admExtErr) {
    console.warn("Admission extension routes not mounted:", admExtErr.message);
  }

  try {
    const { mountExamWorkflowPipelineRoutes } = require("../../routes/exam-workflow-pipeline");
    mountExamWorkflowPipelineRoutes(app, {
      auth,
      asyncHandler,
      enforceModuleAccess,
      enforcePermission,
      PERMISSIONS,
      MODULE_KEYS,
      query,
      auditLog,
      resolvePlatformServiceInstitutionScope,
      archiveRecycleBinItem,
      buildRecycleContextFromRequest,
      normalizeRole,
      ROLES
    });
  } catch (wfErr) {
    console.warn("Exam workflow pipeline routes not mounted:", wfErr.message);
  }

  try {
    const wfSvc = require("../services/examWorkflowPipelineService");
    const { ensureExamPhaseTables } = require("../services/examPhaseTablesService");
    const wfBase = "/api/exam-engine/workflow";
    app.post(
      `${wfBase}/entry-auth/dates`,
      auth,
      asyncHandler(async (req, res) => {
        await ensureExamPhaseTables(query);
        const institutionId = await resolvePlatformServiceInstitutionScope(
          req.user,
          req.body?.institution_id || req.query?.institution_id
        );
        if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
        const result = await wfSvc.saveEntryAuthBatchDates(
          query,
          institutionId,
          req.body?.batch_id,
          req.body?.entry_start || req.body?.entryStart,
          req.body?.entry_end || req.body?.entryEnd,
          {
            notify_window: req.body?.notify_window === true || req.body?.notifyWindow === true || req.body?.open_window === true,
            open_window: req.body?.open_window === true || req.body?.openWindow === true,
            close_window: req.body?.close_window === true || req.body?.closeWindow === true,
            resend: Boolean(req.body?.resend)
          }
        );
        if (result?.error) return res.status(result.status || 400).json({ error: result.error });
        res.json(result);
      })
    );
  } catch (eaDatesErr) {
    console.warn("Entry auth dates fallback route not mounted:", eaDatesErr.message);
  }

  try {
    const wfSvcBatch = require("../services/examWorkflowPipelineService");
    const { ensureExamPhaseTables: ensureExamTablesBatch } = require("../services/examPhaseTablesService");
    const wfBatchBase = "/api/exam-engine/workflow";
    const batchStatusHandler = (mode) => asyncHandler(async (req, res) => {
      await ensureExamTablesBatch(query);
      const institutionId = await resolvePlatformServiceInstitutionScope(
        req.user,
        req.body?.institution_id || req.query?.institution_id
      );
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const batchId = Number(req.params.id || 0);
      if (!batchId) return res.status(400).json({ error: "Batch id required." });
      const result =
        mode === "active"
          ? await wfSvcBatch.activateBatch(query, institutionId, batchId)
          : await wfSvcBatch.deactivateBatch(query, institutionId, batchId);
      if (result?.error) return res.status(result.status || 400).json({ error: result.error });
      res.json({
        ...result,
        message:
          mode === "active"
            ? "Batch activated for Marks Entry, Moderation, and Provisional Merit List."
            : "Batch deactivated for Marks Entry, Moderation, and Provisional Merit List."
      });
    });
    app.post(`${wfBatchBase}/batches/:id/activate`, auth, batchStatusHandler("active"));
    app.post(`${wfBatchBase}/batches/:id/deactivate`, auth, batchStatusHandler("inactive"));
  } catch (batchStatusErr) {
    console.warn("Batch status fallback routes not mounted:", batchStatusErr.message);
  }

  try {
    const { mountExamResultsHubRoutes } = require("../../routes/exam-results-hub");
    mountExamResultsHubRoutes(app, {
      auth,
      asyncHandler,
      enforceModuleAccess,
      enforceAnyModuleAccess,
      MODULE_KEYS,
      query,
      auditLog,
      resolvePlatformServiceInstitutionScope,
      assertInstitutionScopeAccess
    });
  } catch (hubErr) {
    console.warn("Exam results hub routes not mounted:", hubErr.message);
  }

  try {
    const { mountLearnersProgressionRoutes } = require("../../routes/learners-progression");
    mountLearnersProgressionRoutes(app, {
      auth,
      asyncHandler,
      enforceModuleAccess,
      enforceRole,
      enforcePermission,
      PERMISSIONS,
      MODULE_KEYS,
      query,
      auditLog,
      cleanValue,
      resolveTenantInstitutionId,
      assertInstitutionScopeAccess,
      resolvePlatformServiceInstitutionScope,
      ROLES
    });
  } catch (progErr) {
    console.warn("Learners progression routes not mounted:", progErr.message);
  }

  try {
    const { mountSystemConfigRoutes } = require("../../routes/system-config");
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

  // Merit-list exclude/include — fallback if workflow route bundle on server is older than UI.
  try {
    const wfSvcMerit = require("../services/examWorkflowPipelineService");
    const { ensureExamPhaseTables: ensureExamTablesMerit } = require("../services/examPhaseTablesService");
    const { requireExamRole: requireExamRoleMerit } = require("../utils/examRouteRoleGuard");
    const wfMeritBase = "/api/exam-engine/workflow";
    const wfMeritRev = "rev-merit-exclude-fallback-v1";

    app.post(
      `${wfMeritBase}/merit-list/:batchId/exclude-learner`,
      auth,
      asyncHandler(async (req, res) => {
        if (!requireExamRoleMerit(req, res, "moderate", wfMeritRev)) return;
        await ensureExamTablesMerit(query);
        const institutionId = await resolvePlatformServiceInstitutionScope(
          req.user,
          req.body?.institution_id || req.query?.institution_id
        );
        if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: wfMeritRev });
        const batchId = Number(req.params.batchId);
        const learnerId = Number(req.body?.learner_id || 0);
        const result = await wfSvcMerit.excludeLearnerFromMeritList(
          query, institutionId, batchId, learnerId, req.user?.id
        );
        if (result?.error) return res.status(result.status || 400).json({ ...result, rev: wfMeritRev });
        if (auditLog) {
          await auditLog(req.user, "EXAM_WF_MERIT_EXCLUDE_LEARNER", "exam_batch_numbers", batchId, {
            learner_id: learnerId
          });
        }
        return res.json({ ...result, rev: wfMeritRev });
      })
    );

    app.post(
      `${wfMeritBase}/merit-list/:batchId/include-learner`,
      auth,
      asyncHandler(async (req, res) => {
        if (!requireExamRoleMerit(req, res, "moderate", wfMeritRev)) return;
        await ensureExamTablesMerit(query);
        const institutionId = await resolvePlatformServiceInstitutionScope(
          req.user,
          req.body?.institution_id || req.query?.institution_id
        );
        if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: wfMeritRev });
        const batchId = Number(req.params.batchId);
        const learnerId = Number(req.body?.learner_id || 0);
        const result = await wfSvcMerit.includeLearnerInMeritList(
          query, institutionId, batchId, learnerId, req.user?.id
        );
        if (result?.error) return res.status(result.status || 400).json({ ...result, rev: wfMeritRev });
        if (auditLog) {
          await auditLog(req.user, "EXAM_WF_MERIT_INCLUDE_LEARNER", "exam_batch_numbers", batchId, {
            learner_id: learnerId
          });
        }
        return res.json({ ...result, rev: wfMeritRev });
      })
    );
  } catch (meritExcludeErr) {
    console.warn("Merit exclude/include fallback routes not mounted:", meritExcludeErr.message);
  }

  try {
    const { mountMeritVerifyRoutes } = require("../../routes/merit-verify");
    mountMeritVerifyRoutes(app, { query, asyncHandler });
  } catch (meritVerifyErr) {
    console.warn("Merit verification routes not mounted:", meritVerifyErr.message);
  }

  try {
    const { mountCommsRoutes } = require("../../routes/comms");
    mountCommsRoutes(app, {
      auth,
      asyncHandler,
      enforceRole,
      query,
      auditLog,
      resolvePlatformServiceInstitutionScope
    });
  } catch (commsCenterErr) {
    console.warn("Communication Center routes not mounted:", commsCenterErr.message);
  }

  try {
    const { mountEnterpriseCommunicationRoutes } = require("../../routes/enterprise-communication");
    const { sendTransactionalEmail, sendTransactionalSms } = require("../services/otpService");
    const { queueStaffSms } = require("../services/comms/commsService");
    mountEnterpriseCommunicationRoutes(app, {
      auth,
      asyncHandler,
      enforceRole,
      query,
      sendTransactionalEmail,
      sendTransactionalSms,
      queueStaffSms: (payload) => queueStaffSms(query, payload)
    });
    const ecSvc = require("../services/enterpriseCommunicationService");
    ecSvc.startEnterpriseCommunicationScheduler({
      sendEmail: sendTransactionalEmail,
      sendSms: sendTransactionalSms,
      queueStaffSms: (payload) => queueStaffSms(query, payload)
    }, Number(process.env.ENTERPRISE_COMM_SCHEDULER_MS || 15000));
  } catch (ecErr) {
    console.warn("Enterprise Communication routes not mounted:", ecErr.message);
  }

  try {
    const { mountCentralSmsGatewayRoutes } = require("../../routes/central-sms-gateway");
    mountCentralSmsGatewayRoutes(app, {
      auth,
      asyncHandler,
      enforceRole,
      query,
      resolvePlatformServiceInstitutionScope
    });
  } catch (csgErr) {
    console.warn("Central SMS Gateway routes not mounted:", csgErr.message);
  }

  try {
    const { mountComplianceRoutes } = require("../../routes/compliance");
    mountComplianceRoutes(app, {
      auth,
      asyncHandler,
      query,
      auditLog,
      enforceModuleAccess,
      MODULE_KEYS,
      publicWriteRateLimit
    });
    console.log("[IIMS] Compliance routes mounted at /api/compliance and /api/public/data-subject-requests");
  } catch (complianceErr) {
    console.warn("Compliance routes not mounted:", complianceErr.message);
  }

  try {
    app.use(require("../../routes/public-resource-library"));
    app.use(require("../../routes/resource-store-access-log"));
    console.log("[IIMS] Public resource library API mounted at /api/public/resource-library");
  } catch (prlErr) {
    console.warn("Public resource library routes not mounted:", prlErr.message);
  }
}

module.exports = { registerModularRoutes };
