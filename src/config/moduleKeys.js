"use strict";

/**
 * Canonical module permission keys shared by app routes and bootstrap seeds.
 * Keep in sync with dashboard MODULE_KEY_BY_ID where applicable.
 */
const MODULE_KEYS = {
  ADMISSION: "admission",
  REGISTRATION: "register-center",
  ACCESS_CONTROL: "access-control",
  SECURITY_AUDIT: "security-audit",
  SYSTEM_OPS_CENTER: "system-ops-center",
  SYSTEM_INCIDENT_RESPONSE: "system-incident-response",
  INSTITUTIONS_USERS_REGISTRY: "institutions-users-registry",
  RECYCLE_BIN: "recycle-bin",
  CBC_CURRICULUM_EDITOR: "cbc-curriculum-editor",
  MANAGEMENT_TEACHERS: "management-teachers",
  MANAGEMENT_NON_TEACHING: "management-non-teaching",
  STAFF_SERVICE_PROVIDERS: "staff-service-providers",
  MANAGEMENT_BOM: "management-bom",
  MANAGEMENT_PA: "management-pa",
  MANAGEMENT_SPONSORS: "management-sponsors",
  MANAGEMENT_SERVICE_PROVIDERS: "management-service-providers",
  SERVICE_PROVIDERS_HUB: "service-providers-hub",
  SERVICE_PROVIDERS_BIO: "service-providers-bio",
  SERVICE_PROVIDER_TENDERS: "service-provider-tenders",
  SERVICE_PROVIDER_TENDERS_PAST: "service-provider-tenders-past",
  SERVICE_PROVIDER_TENDER_APPLY: "service-provider-tender-apply",
  MANAGEMENT_TEACHER_RESOURCES: "management-teacher-resources",
  ATTENDANCE: "attendance",
  ACADEMIC_EXAMS: "academic-exams",
  ACADEMIC_MARKS: "academic-marks",
  EXAM_GENERATION: "exam-generation",
  EXAM_DATABASE: "exam-database",
  EXAM_ENTRY: "exam-entry",
  EXAM_MODERATION: "exam-moderation",
  EXAM_SCRIPTS: "exam-scripts",
  ASSESSMENT_REPORTS: "assessment-reports",
  PROGRESS_REPORTS: "progress-reports",
  GRADEBOOK: "gradebook",
  ASSESSMENT_TRACKING: "assessment-tracking",
  EXAM_ANALYTICS: "exam-analytics",
  EXAM_ARCHIVES: "exam-archives",
  HR_LEAVE: "hr-leave",
  HR_RECRUITMENT: "hr-recruitment",
  FINANCE_FEE_STRUCTURE: "finance-fee-structure",
  FINANCE_FEE_PAYMENTS: "finance-fee-payments",
  FINANCE_PROCUREMENT: "finance-procurement",
  FINANCE_PAYROLL: "finance-payroll",
  FINANCE_SALARY_ADVANCE: "finance-salary-advance",
  COMMUNICATION_ANNOUNCEMENTS: "communication-announcements",
  COMMUNICATION_MESSAGES: "communication-messages",
  COMMS_CENTER: "comms-center",
  LEARNER_RESOURCES: "learner-resources",
  WELFARE_MEMBERS: "welfare-members",
  WELFARE_CONTRIBUTIONS: "welfare-contributions",
  WELFARE_LOANS: "welfare-loans",
  LAWS: "laws",
  DASHBOARD: "dashboard",
  DASHBOARD_ALERTS_ANNOUNCEMENTS: "dashboard-alerts-announcements",
  DASHBOARD_ATTENDANCE_LIST: "dashboard-attendance-list",
  DASHBOARD_PERFORMANCE: "dashboard-performance",
  DASHBOARD_FEE_COLLECTION: "dashboard-fee-collection",
  DASHBOARD_OUTSTANDING_BALANCES: "dashboard-outstanding-balances",
  SEARCH: "search",
  PARENT_RESULTS: "parent-results",
  LEARNER_MATERIALS: "learner-materials",
  ADMISSION_REGISTER: "admission-register",
  ADMISSION_FORM: "admission-form",
  ADMISSION_LETTER: "admission-letter",
  ADMISSION_BIO_DATA_BULK_UPLOAD: "admission-bio-data-bulk-upload",
  ATTENDANCE_TEACHER_REGISTER: "attendance-teacher-register",
  ATTENDANCE_SUPPORT_STAFF_REGISTER: "attendance-support-staff-register",
  ATTENDANCE_LEARNER_REGISTER: "attendance-learner-register",
  STAFF_PROFILE_TEACHER: "staff-profile-teacher",
  STAFF_PROFILE_SUPPORT_STAFF: "staff-profile-support-staff",
  REGISTER_INSTITUTION: "register-institution",
  REGISTER_USERS: "register-users",
  SECURITY_LOGIN_AUDIT: "security-login-audit",
  INSTITUTION_LETTERHEAD_UPLOAD: "institution-letterhead-upload",
  INSTITUTION_PROFILE_SETTINGS: "institution-profile-settings",
  INSTITUTION_UPLOADS: "institution-uploads",
  HR_INSTITUTIONAL_LETTERS: "hr-institutional-letters",
  FINANCE_FEE_STATUS: "finance-fee-status",
  INSTITUTIONAL_REGISTERS: "institutional-registers",
  AI_SETTINGS: "ai-settings",
  SYSTEM_BACKUP: "system-backup",
  SYSTEM_CONFIG: "system-config",
  DOCUMENT_TEMPLATES: "document-templates",
  CURRICULUM_MANAGEMENT: "curriculum-management",
  CONTENT_MANAGEMENT: "content-management",
  TEACHER_PROFESSIONAL_SCHEMES: "teacher-professional-schemes",
  TEACHER_PROFESSIONAL_LESSON_PLANS: "teacher-professional-lesson-plans",
  TEACHER_PROFESSIONAL_LESSON_NOTES: "teacher-professional-lesson-notes",
  TEACHER_PROFESSIONAL_RECORD_OF_WORK: "teacher-professional-record-of-work",
  TEACHER_PROFESSIONAL_MARK_BOOKS: "teacher-professional-mark-books",
  TEACHER_PROFESSIONAL_ASSESSMENT_RECORDS: "teacher-professional-assessment-records",
  TEACHER_PROFESSIONAL_TIMETABLE: "teacher-professional-timetable",
  MISCONDUCT_TRACK: "misconduct-track",
  DASHBOARD_MISCONDUCT: "dashboard-misconduct",
  /** Control Centre + Communication portal request inbox (admission, vacancy, SSD institution applications). */
  CONTROL_REQUESTS: "control-requests",
  DASHBOARD_ENROLLMENT_TRENDS: "dashboard-enrollment-trends",
  DASHBOARD_GRADE_POPULATION: "dashboard-grade-population",
  DASHBOARD_ATTENDANCE_HEATMAP: "dashboard-attendance-heatmap",
  DASHBOARD_INSTITUTION_MATRIX: "dashboard-institution-matrix"
};

/** Teacher Professional Documents — each sub-module is a separate grantable right (rev117). */
const TEACHER_PROFESSIONAL_SUBMODULE_KEYS = [
  MODULE_KEYS.TEACHER_PROFESSIONAL_SCHEMES,
  MODULE_KEYS.TEACHER_PROFESSIONAL_LESSON_PLANS,
  MODULE_KEYS.TEACHER_PROFESSIONAL_LESSON_NOTES,
  MODULE_KEYS.TEACHER_PROFESSIONAL_RECORD_OF_WORK,
  MODULE_KEYS.TEACHER_PROFESSIONAL_MARK_BOOKS,
  MODULE_KEYS.TEACHER_PROFESSIONAL_ASSESSMENT_RECORDS,
  MODULE_KEYS.TEACHER_PROFESSIONAL_TIMETABLE
];

/** Institution-facing examination sub-modules (rev115-hosting-ready). */
const EXAM_SUBMODULE_KEYS = [
  MODULE_KEYS.EXAM_GENERATION,
  MODULE_KEYS.EXAM_DATABASE,
  MODULE_KEYS.EXAM_ENTRY,
  MODULE_KEYS.EXAM_MODERATION,
  MODULE_KEYS.EXAM_SCRIPTS,
  MODULE_KEYS.ASSESSMENT_REPORTS,
  MODULE_KEYS.PROGRESS_REPORTS,
  MODULE_KEYS.GRADEBOOK,
  MODULE_KEYS.ASSESSMENT_TRACKING,
  MODULE_KEYS.EXAM_ANALYTICS,
  MODULE_KEYS.EXAM_ARCHIVES
];

/** Legacy parent keys still honored on exam API routes during migration. */
const EXAM_MODULE_ACCESS_KEYS = [
  ...EXAM_SUBMODULE_KEYS,
  MODULE_KEYS.CBC_CURRICULUM_EDITOR,
  MODULE_KEYS.ACADEMIC_EXAMS,
  MODULE_KEYS.ACADEMIC_MARKS
];

module.exports = {
  MODULE_KEYS,
  EXAM_SUBMODULE_KEYS,
  EXAM_MODULE_ACCESS_KEYS,
  TEACHER_PROFESSIONAL_SUBMODULE_KEYS
};
