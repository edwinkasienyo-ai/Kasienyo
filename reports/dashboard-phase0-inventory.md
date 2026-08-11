# PHASE 0 INVENTORY REPORT

## 0a — openModule & module targets
- `openModule()` definition: line 28845
- `openModule()` body ends ~line 29278
- `render*` functions: 121
- `moduleConfigs` keys found: 25
- `targetModule ===` literals in openModule: 67
- `render*` calls inside openModule: 1

### Render functions by domain (line ranges = first line of each function)

**admission** (5 functions, approx lines 19199–33074)
  - renderAdmissionRegisterTable @ line 19199
  - renderAdmissionParentGuardianTable @ line 19399
  - renderLearnerDisciplineHub @ line 27300
  - renderAdmissionProcessingCentre @ line 32874
  - renderAdmissionRegisterHorizontal @ line 33074

**attendance** (4 functions, approx lines 25460–31626)
  - renderDashboardAttendanceKpiRow @ line 25460
  - renderAttendanceManagementHub @ line 28024
  - renderLessonAllocationDatabase @ line 31514
  - renderLessonAllocationMatrix @ line 31626

**communication** (2 functions, approx lines 25523–25681)
  - renderDashboardAnnouncementComposer @ line 25523
  - renderDashboardInstitutionAnnouncementsViewer @ line 25681

**dashboard-shell** (26 functions, approx lines 6352–32262)
  - renderInstitutionsRegistry @ line 6352
  - renderInstitutionEditModule @ line 6623
  - renderInstitutionLetterheadModule @ line 7074
  - renderInstitutionUploadsModule @ line 7252
  - renderInstitutionGradePerformance @ line 22853
  - renderInstitutionPopulation @ line 22974
  - renderEnterpriseMix @ line 23011
  - renderDashboardAnalyticsSkeleton @ line 23067
  - renderDashboardKpiCards @ line 23082
  - renderDashboardInstitutionPicker @ line 25267
  - renderEnterprisePopulationDonutCard @ line 25428
  - renderEnterpriseUsersDonutCard @ line 25444
  - renderEnterpriseAnalyticsGrid @ line 25481
  - renderEnterpriseMatrixCard @ line 25498
  - renderInstitutionAnalyticsGrid @ line 25584
  - renderMoeInstitutionListCard @ line 25734
  - renderDashboardAlertsPanel @ line 25931
  - renderDashboardAnalyticsGridForScope @ line 25986
  - renderDashboardAnalytics @ line 26006
  - renderPrimaryDashboardHub @ line 26421
  - renderEnterprisePlaceholderHub @ line 29501
  - renderInstitutionApprovalWorkflow @ line 29736
  - renderEnterpriseRegistrationHub @ line 29853
  - renderSidebarInstitutionBranding @ line 30020
  - renderInstitutionalLettersHub @ line 30464
  - renderInstitutionalRegistersHub @ line 32262

**exam** (15 functions, approx lines 8095–33412)
  - renderExamGenerationPanel @ line 8095
  - renderExamMarksEntryPanel @ line 9075
  - renderExamResultScriptsPanel @ line 9443
  - renderExamAssessmentReportPanel @ line 9620
  - renderExamLearnerPerformancePanel @ line 9838
  - renderExamAnalyticsPanel @ line 10094
  - renderExamAiCopilotPanel @ line 10196
  - renderExamQuestionBankPanel @ line 10298
  - renderExamTemplateManagerPanel @ line 10696
  - renderExamArchivePanel @ line 10946
  - renderExamSettingsPanel @ line 11146
  - renderSsdExamInstitutionPicker @ line 11347
  - renderCbcCurriculumEditor @ line 11395
  - renderExamEngineSidebarHtml @ line 29260
  - renderExamQrScanHub @ line 33412

**finance** (3 functions, approx lines 1104–32091)
  - renderFinanceHub @ line 1104
  - renderDashboardLiveFeedBanner @ line 25254
  - renderFeeStatusHub @ line 32091

**misc** (48 functions, approx lines 1017–33555)
  - renderHorizontalSubmoduleTabs @ line 1017
  - renderWelfareHub @ line 1154
  - renderSystemRegistration @ line 3132
  - renderUsersDirectoryActionsCell @ line 4541
  - renderUsersDirectoryTableRow @ line 4570
  - renderUsersDirectoryTable @ line 4580
  - renderModuleRightsUserSelectOptions @ line 4945
  - renderSystemDemoData @ line 6051
  - renderRecycleBin @ line 7256
  - renderSessionMonitoringPanel @ line 7351
  - renderSystemOpsCenter @ line 7398
  - renderSystemIncidentResponse @ line 7497
  - renderAcademicEngine @ line 11333
  - renderTable @ line 18461
  - renderModuleSummary @ line 18494
  - renderCrudModule @ line 21771
  - renderDonutPanel @ line 22336
  - renderDonutWithHorizontalLegend @ line 22568
  - renderHorizontalLevelBar @ line 22750
  - renderMicroStatPills @ line 23202
  - renderDonutLegendGrid @ line 23220
  - renderDonutSplitCard @ line 23264
  - renderPopulationDonutCard @ line 23336
  - renderMatrixDonutCard @ line 23354
  - renderPerformanceGradeMeansPanel @ line 23785
  - renderPerformanceAdvancedShell @ line 23823
  - renderMisconductDrilldownRows @ line 24304
  - renderMisconductTrackPanel @ line 24451
  - renderPerformanceCardHeader @ line 24674
  - renderMisconductPerformanceRow @ line 25415
  - renderStrengthPerLearningAreaCard @ line 25677
  - renderMoeAnalyticsGrid @ line 25719
  - renderTscAnalyticsGrid @ line 25753
  - renderControlCentreRequestsModule @ line 26947
  - renderSearchActionButtons @ line 27405
  - renderPasswordPolicyBanner @ line 27957
  - renderMisconductTrackModule @ line 28735
  - renderProfileCenter @ line 30285
  - renderCapitationUploadHub @ line 30577
  - renderTimetableClashDetection @ line 30772
  - renderAiTimetableHub @ line 30842
  - renderOfficialTimetableTableHtml @ line 31062
  - renderAllOfficialTimetablesHtml @ line 31189
  - renderPersonalTimetableGridHtml @ line 31214
  - renderSystemConfigurationHub @ line 32146
  - renderAiSettingsPanel @ line 33002
  - renderSocialStudiesMapsHub @ line 33267
  - renderParentsDirectoryHub @ line 33555

**security** (4 functions, approx lines 4638–6144)
  - renderSecurityUsersDirectory @ line 4638
  - renderCredentialsResetHub @ line 4741
  - renderModuleSuspensionAccess @ line 5770
  - renderSecurityAudit @ line 6144

**staff-hr** (13 functions, approx lines 1132–31293)
  - renderHrHub @ line 1132
  - renderAccessManagementSubmoduleChrome @ line 4617
  - renderStaffStatusPanel @ line 22849
  - renderStaffDonutCard @ line 23345
  - renderTeacherDistributionDonutCard @ line 23365
  - renderTeachersPopulationDonutCard @ line 23374
  - renderTeacherDistributionListMarkup @ line 25638
  - renderTeacherDistributionCard @ line 25667
  - renderRegistrationStaffLinkPanel @ line 26770
  - renderStaffDatabasePanel @ line 26864
  - renderStaffServiceHub @ line 26978
  - renderTeacherTimetableHub @ line 27131
  - renderTeacherTimetablePersonalView @ line 31293

**templates** (1 functions, approx lines 33531–33531)
  - renderTemplateManagementHub @ line 33531

### targetModule literals in openModule()
  - admission-processing-centre
  - admission-register-horizontal
  - ai-settings
  - attendance
  - comms-center
  - communication-announcements
  - communication-requests
  - control-requests
  - dashboard
  - dashboard-bom
  - dashboard-enterprise
  - dashboard-finance
  - dashboard-hr
  - dashboard-institution
  - dashboard-learner
  - dashboard-moe
  - dashboard-parent
  - dashboard-service-provider
  - dashboard-support-staff
  - dashboard-teacher
  - dashboard-tsc
  - enterprise-access-management
  - enterprise-ai
  - enterprise-cloud
  - enterprise-communication
  - enterprise-control
  - enterprise-institution-registration
  - enterprise-registration
  - enterprise-security
  - enterprise-subscription
  - enterprise-users-registration
  - exam-qr-scan
  - governance-hub
  - institution-letterhead-upload
  - institution-profile-settings
  - institution-templates
  - institutional-registers
  - learner-daily-register
  - learner-materials
  - library-hostel-transport
  - management-staff-service
  - marks-entry-window-comms
  - misconduct-track
  - moe-communication-hub
  - parents-directory
  - parents-results
  - social-studies-maps
  - staff-daily-register
  - system-academic-engine
  - system-access-control
  - system-audit
  - system-cbc-editor
  - system-config
  - system-credentials-reset
  - system-demo-data
  - system-incident-response
  - system-institution-edit
  - system-institution-uploads
  - system-module-suspension
  - system-ops-center
  - system-recycle-bin
  - system-register
  - system-registry
  - system-users-directory
  - teacher-professional
  - timetable-hub
  - tsc-communication-hub

### moduleConfigs keys (CRUD modules)
  - academic-exams
  - academic-marks
  - communication-announcements
  - communication-messages
  - finance-fee-payments
  - finance-fee-structure
  - finance-payroll
  - finance-procurement
  - finance-salary-advance
  - hr-leave
  - hr-recruitment
  - management-bom
  - management-non-teaching
  - management-pa
  - management-service-providers
  - management-sponsors
  - management-teacher-resources
  - management-teachers
  - service-provider-tender-apply
  - service-provider-tenders
  - service-provider-tenders-past
  - service-providers-bio
  - welfare-contributions
  - welfare-loans
  - welfare-members

## 0b — dashboard.html scripts
- Script tags: 155
- Total known JS: **7163 KB (~7.0 MB)**
- Exam-lazy candidates: **3768 KB** (57 files)
- Core-eager: **2078 KB** (32 files)
- Hub/other defer: **1317 KB** (66 files)

| KB | Category | Script |
|----:|----------|--------|
| 1546 | core-eager | /dashboard.js |
| 1541 | exam-lazy | /js/imis-exam-workflow-pipeline.js |
| 885 | exam-lazy | /js/vendor/html2pdf.bundle.min.js |
| 280 | exam-lazy | /js/imis-merit-list-report.js |
| 261 | hub-defer | /vendor/jsQR.js |
| 200 | exam-lazy | /vendor/chart.umd.js |
| 137 | exam-lazy | /js/imis-exam-engine.js |
| 82 | hub-defer | /js/imis-admission-ext.js |
| 81 | core-eager | /dashboard-photo-layout.js |
| 68 | core-eager | /js/dashboard-institution.js |
| 61 | exam-lazy | /js/imis-exam-academic-context.js |
| 59 | hub-defer | /modules/template-management/hub.js |
| 55 | exam-lazy | /js/imis-merit-grade-analytics.js |
| 54 | core-eager | /js/dashboard-data.js |
| 52 | exam-lazy | /js/imis-exam-dedicated-renderers.js |
| 45 | hub-defer | /js/imis-admission-documents.js |
| 42 | exam-lazy | /js/imis-exam-module-specs.js |
| 42 | hub-defer | /js/imis-users-profile-hub.js |
| 42 | hub-defer | /js/imis-comms-center.js |
| 39 | hub-defer | /js/imis-leave-recovery-hub.js |
| 38 | hub-defer | /js/imis-laboratory-shared.js |
| 37 | hub-defer | /js/imis-assignments-hub.js |
| 36 | exam-lazy | /js/imis-exam-engine-registry.js |
| 34 | exam-lazy | /js/imis-exam-workspace-hub.js |
| 31 | hub-defer | /js/imis-learner-attendance-shared.js |
| 31 | hub-defer | /js/imis-attendance-ecosystem-shared.js |
| 31 | core-eager | /js/dashboard-enterprise.js |
| 30 | hub-defer | /js/imis-staff-workforce-shared.js |
| 30 | hub-defer | /js/imis-enterprise-modules-restore.js |
| 29 | hub-defer | /modules/misconduct/hub.js |
| 28 | hub-defer | /js/imis-biometric-camera.js |
| 26 | core-eager | /js/imis-phase6-platform-services.js |
| 26 | hub-defer | /js/imis-parent-management-hub.js |
| 26 | hub-defer | /js/imis-professional-documents-shared.js |
| 26 | core-eager | /js/dashboard-v2-catalog.js |
| 26 | core-eager | /js/dashboard-teacher.js |
| 26 | hub-defer | /js/imis-security-module.js |
| 25 | exam-lazy | /js/imis-exam-module-renderer.js |
| 25 | hub-defer | /js/imis-biometric-enrollment.js |
| 23 | core-eager | /js/imis-phase1-shell.js |
| 23 | exam-lazy | /js/imis-exam-planning-curriculum.js |
| 23 | exam-lazy | /js/imis-exam-registration.js |
| 22 | exam-lazy | /js/imis-exam-workspace-catalog.js |
| 22 | hub-defer | /js/imis-module-suspension.js |
| 22 | hub-defer | /js/imis-admission-application-process-hub.js |
| 22 | core-eager | /js/dashboard-v2-shared.js |
| 21 | exam-lazy | /js/imis-exam-planning-curriculum-database.js |
| 21 | hub-defer | /js/imis-vacancies-hub.js |
| 21 | hub-defer | /modules/control-centre/requests-hub.js |
| 20 | exam-lazy | /js/imis-exam-foundation-workspaces.js |
| 20 | exam-lazy | /js/imis-exam-functional-forms.js |
| 20 | hub-defer | /js/imis-lesson-reminder-panel.js |
| 20 | hub-defer | /js/imis-institution-command-center.js |
| 19 | exam-lazy | /js/imis-exam-dashboards.js |
| 18 | core-eager | /js/imis-phase2-shell.js |
| 18 | exam-lazy | /js/imis-exam-command-center.js |
| 18 | hub-defer | /js/imis-pre-cleanup-module-restore.js |
| 17 | hub-defer | /js/imis-lesson-attendance-shared.js |
| 17 | exam-lazy | /js/imis-exam-enterprise-layer.js |
| 17 | exam-lazy | /js/imis-exam-workspace-shell.js |
| 17 | hub-defer | /js/imis-institution-letterhead.js |
| 16 | core-eager | /js/imis-dashboard-themes.js |
| 16 | exam-lazy | /js/imis-exam-script-report.js |
| 16 | exam-lazy | /js/imis-marks-entry-wizard.js |
| 16 | exam-lazy | /js/imis-exam-ocr-upload.js |
| 16 | hub-defer | /js/imis-institution-profile.js |
| 15 | exam-lazy | /js/imis-marks-entry-window-comms.js |
| 15 | core-eager | /js/dashboard-moe.js |
| 14 | hub-defer | /js/imis-biometric-attendance.js |
| 14 | hub-defer | /js/imis-sidebar-rev521.js |
| 13 | exam-lazy | /js/imis-exam-universal-workspace.js |
| 13 | hub-defer | /imis-biometric.js |
| 13 | hub-defer | /js/imis-enterprise-communication.js |
| 12 | core-eager | /js/imis-extensions.js |
| 12 | core-eager | /js/dashboard-charts.js |
| 12 | core-eager | /js/dashboard-tsc.js |
| 12 | core-eager | /js/dashboard-parent.js |
| 11 | exam-lazy | /js/imis-exam-academic-engine-registry.js |
| 11 | exam-lazy | /js/imis-exam-creation-hub.js |
| 11 | hub-defer | /js/imis-global-search.js |
| 11 | core-eager | /js/dashboard-learner.js |
| 10 | exam-lazy | /js/imis-exam-nav.js |
| 10 | hub-defer | /js/imis-standalone-hub-shared.js |
| 10 | hub-defer | /js/imis-duty-devotion-panel.js |
| 9 | core-eager | /js/dashboard-loader.js |
| 9 | hub-defer | /modules/content-management/hub.js |
| 9 | hub-defer | /js/imis-install-app.js |
| 9 | hub-defer | /js/imis-assessment-intelligence-centre.js |
| 8 | hub-defer | /js/imis-staff-appraisal.js |
| 8 | exam-lazy | /js/imis-exam-curriculum-meta.js |
| 8 | core-eager | /js/dashboard-hr.js |
| 8 | core-eager | /js/dashboard-bom.js |
| 7 | core-eager | /js/imis-phase2-monitor.js |
| 7 | exam-lazy | /js/imis-exam-module-foundation.js |
| 7 | exam-lazy | /js/imis-exam-layout-kit.js |
| 7 | core-eager | /js/dashboard-national-filters.js |
| 7 | hub-defer | /js/imis-national-communication-shared.js |
| 7 | core-eager | /js/dashboard-finance.js |
| 6 | exam-lazy | /js/imis-exam-workspace-registry.js |
| 6 | exam-lazy | /js/imis-exam-ai.js |
| 6 | exam-lazy | /js/imis-exam-dashboard-achievement.js |
| 6 | hub-defer | /js/imis-module-gap-hub.js |
| 6 | hub-defer | /js/imis-ict-hub.js |
| 5 | core-eager | /js/imis-desktop-parity.js |
| 5 | hub-defer | /js/imis-offline-sync.js |
| 5 | exam-lazy | /js/exam-v2/exam-merit-moderation.js |
| 5 | exam-lazy | /js/imis-exam-cbc.js |
| 5 | exam-lazy | /js/imis-exam-analytics.js |
| 5 | exam-lazy | /js/imis-exam-comm.js |
| 5 | exam-lazy | /js/imis-exam-archives.js |
| 5 | exam-lazy | /js/imis-exam-dashboard-cbc.js |
| 5 | exam-lazy | /js/imis-exam-dashboard-exam-analytics.js |
| 5 | hub-defer | /js/imis-library-hub.js |
| 5 | hub-defer | /js/imis-hostel-hub.js |
| 5 | hub-defer | /js/imis-transport-hub.js |
| 5 | core-eager | /js/dashboard-service-provider.js |
| 5 | core-eager | /js/dashboard-support-staff.js |
| 4 | exam-lazy | /js/imis-exam-engine-boundary.js |
| 4 | exam-lazy | /js/imis-exam-creation-extended.js |
| 4 | exam-lazy | /js/imis-exam-dashboard-assessment-analytics.js |
| 4 | hub-defer | /js/imis-http-circuit.js |
| 4 | hub-defer | /js/imis-polling-guard.js |
| 3 | hub-defer | /js/imis-attendance-ecosystem-hub.js |
| 3 | hub-defer | /modules/shared/enterprise-actions.js |
| 3 | hub-defer | /modules/template-engine/template-preview.js |
| 3 | hub-defer | /modules/template-engine/template-generator.js |
| 3 | exam-lazy | /js/imis-exam-event-bus.js |
| 3 | exam-lazy | /js/imis-exam-workspace-loader.js |
| 3 | exam-lazy | /js/exam-v2/exam-workflow-state.js |
| 3 | exam-lazy | /js/exam-v2/exam-tab-router.js |
| 3 | exam-lazy | /js/imis-exam-marking.js |
| 3 | exam-lazy | /js/imis-exam-results.js |
| 3 | hub-defer | /js/imis-laboratory-hub.js |
| 2 | core-eager | /imis-frontend-guard.js |
| 2 | hub-defer | /js/imis-lesson-attendance-hub.js |
| 2 | hub-defer | /js/imis-staff-workforce-hub.js |
| 2 | hub-defer | /js/imis-learner-attendance-hub.js |
| 2 | exam-lazy | /js/imis-exam-charts.js |
| 2 | exam-lazy | /js/imis-exam-domain-primary.js |
| 2 | hub-defer | /js/imis-header-amendments-rev414.js |
| 1 | core-eager | /js/imis-dashboard-asset-rev.js |
| 1 | core-eager | /imis-browser-polyfill.js |
| 1 | core-eager | /js/imis-sw-unregister.js |
| 1 | hub-defer | /modules/teacher-professional/workspace.js |
| 1 | hub-defer | /modules/template-engine/template-engine.js |
| 1 | core-eager | /js/imis-nav-compact.js |
| 1 | exam-lazy | /js/exam-v2/exam-batch-loader.js |
| 1 | exam-lazy | /js/exam-v2/exam-marks-entry.js |
| 1 | exam-lazy | /js/imis-exam-planning.js |
| 1 | hub-defer | /js/imis-professional-documents-hub.js |
| 1 | hub-defer | /js/imis-moe-communication-hub.js |
| 1 | hub-defer | /js/imis-tsc-communication-hub.js |
| 1 | hub-defer | /js/imis-no-demo.js |
| 0 | hub-defer | /modules/template-engine/document-security.js |
| 0 | hub-defer | /pwa-register.js |

## 0c — window.IMIS_* / window.imis* globals
- Unique global names: **31**

### IMIS_ACADEMIC_ENGINE_REGISTRY
  - reads: 6, writes: 0
  - read from: public/dashboard.js
### IMIS_ADMISSION_DOCUMENTS
  - reads: 6, writes: 0
  - read from: public/dashboard.js
### IMIS_COMMS_CENTER
  - reads: 2, writes: 0
  - read from: public/dashboard.js
### IMIS_DASHBOARD_DATA
  - reads: 5, writes: 0
  - read from: public/dashboard.js
### IMIS_DASHBOARD_DEMO
  - reads: 5, writes: 0
  - read from: public/dashboard.js
### IMIS_DASHBOARD_LOADER
  - reads: 7, writes: 0
  - read from: public/dashboard.js
### IMIS_DASHBOARD_THEMES
  - reads: 4, writes: 0
  - read from: public/dashboard.js
### IMIS_ENTERPRISE_COMMUNICATION
  - reads: 2, writes: 0
  - read from: public/dashboard.js
### IMIS_EXAM_ACADEMIC_CONTEXT_MODULE
  - reads: 4, writes: 0
  - read from: public/dashboard.js
### IMIS_EXAM_ENGINE
  - reads: 5, writes: 0
  - read from: public/dashboard.js
### IMIS_EXAM_ENGINE_REGISTRY
  - reads: 9, writes: 0
  - read from: public/dashboard.js
### IMIS_EXAM_EVENT_BUS
  - reads: 2, writes: 0
  - read from: public/dashboard.js
### IMIS_EXTENSIONS
  - reads: 7, writes: 0
  - read from: public/dashboard.js
### IMIS_HTTP
  - reads: 1, writes: 0
  - read from: public/dashboard.js
### IMIS_INSTALL_APP
  - reads: 2, writes: 0
  - read from: public/dashboard.js
### IMIS_INSTITUTION_LETTERHEAD
  - reads: 6, writes: 0
  - read from: public/dashboard.js
### IMIS_MARKS_ENTRY_WINDOW_COMMS
  - reads: 2, writes: 0
  - read from: public/dashboard.js
### IMIS_MODULE_INHERITANCE
  - reads: 4, writes: 0
  - read from: public/dashboard.js
### IMIS_MODULE_SUSPENSION
  - reads: 2, writes: 0
  - read from: public/dashboard.js
### IMIS_MOE_COMM_HUB
  - reads: 2, writes: 0
  - read from: public/dashboard.js
### IMIS_NAV
  - reads: 2, writes: 0
  - read from: public/dashboard.js
### IMIS_PHASE1
  - reads: 2, writes: 0
  - read from: public/dashboard.js
### IMIS_PHASE2_MONITOR
  - reads: 4, writes: 0
  - read from: public/dashboard.js
### IMIS_PHASE4_HUBS
  - reads: 4, writes: 0
  - read from: public/dashboard.js
### IMIS_PHASE5
  - reads: 2, writes: 0
  - read from: public/dashboard.js
### IMIS_PHASE6
  - reads: 6, writes: 0
  - read from: public/dashboard.js
### IMIS_ROLE_DASHBOARDS_V2
  - reads: 1, writes: 0
  - read from: public/dashboard.js
### IMIS_TSC_COMM_HUB
  - reads: 2, writes: 0
  - read from: public/dashboard.js
### IMIS_V2
  - reads: 1, writes: 0
  - read from: public/dashboard.js
### imisPdfPreview
  - reads: 1, writes: 0
  - read from: public/dashboard.js
### imisSkeleton
  - reads: 1, writes: 0
  - read from: public/dashboard.js

## 0d — Baseline (computed; confirm in browser Network tab)
- **Computed upfront JS (all script tags): 7163 KB (~7.00 MB)**
- **Non-exam baseline after Phase 1 (estimate): ~3395 KB (~3.32 MB)**
- Manual browser check still required: DevTools → Network → disable cache → load `/dashboard.html` → sum JS transferred + note DOMContentLoaded / LCP.