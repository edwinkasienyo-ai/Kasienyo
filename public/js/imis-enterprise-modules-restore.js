/**
 * Restores enterprise parent modules, submodules, and openModule routes lost when
 * dashboard.js was recovered from dashboard-export after disk cleanup (rev405).
 */
(function (global) {
  if (typeof ENTERPRISE_PARENT_MODULES === "undefined" || typeof SIDEBAR_SUBMODULES === "undefined") {
    console.warn("[IMIS] enterprise modules restore skipped — dashboard.js not loaded");
    return;
  }

  function sub(parentId, focusKey, rows) {
    return rows.map(([id, label, focus, extra = {}]) => ({
      id,
      label,
      targetModule: parentId,
      options: { [focusKey]: focus, ...extra }
    }));
  }

  const EXTRA_PARENTS = [
    { id: "learner-attendance-management", label: "Learner Attendance & Daily Register", group: "Attendance" },
    { id: "staff-workforce-management", label: "Staff Attendance & Workforce Management", group: "Attendance" },
    { id: "assignments-hub", label: "Assignments & Learning Resources", group: "Examinations & Academic" },
    { id: "vacancies-hub", label: "HR Vacancies", group: "HR" },
    { id: "hr-staff-hub", label: "HR Staff Hub", group: "HR" },
    { id: "leave-recovery-hub", label: "Leave & Time Off Management", group: "HR" },
    { id: "library-management", label: "Library Management", group: "Library · ICT · Boarding · Transport" },
    { id: "laboratory-management", label: "Laboratory Management", group: "Library · ICT · Boarding · Transport" },
    { id: "ict-management", label: "ICT Management", group: "Library · ICT · Boarding · Transport" },
    { id: "hostel-management", label: "Hostel Management", group: "Library · ICT · Boarding · Transport" },
    { id: "transport-management", label: "Transport Management", group: "Library · ICT · Boarding · Transport" },
    { id: "procurement-hub", label: "Procurement Hub", group: "Finance" },
    { id: "stores-inventory-management", label: "Stores & Inventory Management", group: "Finance" },
    { id: "parent-management", label: "Parent Management", group: "Admissions & Learners" },
    { id: "reporting-centre", label: "Reporting Centre", group: "Registers & Reports", roles: ["SUPER_SYSTEM_DEVELOPER"] },
    { id: "event-management", label: "Event Management", group: "Communication" },
    { id: "content-management", label: "Circulars & School Rules", group: "Settings & Governance" },
    { id: "system-config", label: "System Configuration", group: "Settings & Governance", roles: ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"] }
  ];

  const existingParentIds = new Set(ENTERPRISE_PARENT_MODULES.map((m) => m.id));
  EXTRA_PARENTS.forEach((item) => {
    if (!existingParentIds.has(item.id)) ENTERPRISE_PARENT_MODULES.push(item);
  });

  const REMOVED_PARENT_MODULE_IDS = new Set(["attendance-ecosystem", "staff-daily-register"]);
  for (let i = ENTERPRISE_PARENT_MODULES.length - 1; i >= 0; i -= 1) {
    if (REMOVED_PARENT_MODULE_IDS.has(ENTERPRISE_PARENT_MODULES[i].id)) ENTERPRISE_PARENT_MODULES.splice(i, 1);
  }
  delete SIDEBAR_SUBMODULES["attendance-ecosystem"];
  delete SIDEBAR_SUBMODULES["staff-daily-register"];

  const MODULE_LABEL_UPDATES = {
    "parent-management": { group: "Admissions, Learners Registration & Data" },
    "learner-attendance-management": { group: "Attendance" },
    "staff-workforce-management": { group: "Attendance" },
    "assignments-hub": { group: "Examinations & Academic" },
    "vacancies-hub": { group: "HR" },
    "hr-staff-hub": { group: "HR" },
    "leave-recovery-hub": { group: "HR" },
    "procurement-hub": { group: "Finance" },
    "stores-inventory-management": { group: "Finance" },
    "library-management": { group: "Library · ICT · Boarding · Transport" },
    "laboratory-management": { group: "Library · ICT · Boarding · Transport" },
    "ict-management": { group: "Library · ICT · Boarding · Transport" },
    "hostel-management": { group: "Library · ICT · Boarding · Transport" },
    "transport-management": { group: "Library · ICT · Boarding · Transport" },
    "reporting-centre": { group: "Registers & Reports" },
    "event-management": { group: "Communication" },
    "content-management": { group: "Settings & Governance", label: "Circulars & School Rules" },
    "system-config": { group: "Settings & Governance" }
  };
  ENTERPRISE_PARENT_MODULES.forEach((item) => {
    const patch = MODULE_LABEL_UPDATES[item.id];
    if (patch) Object.assign(item, patch);
  });

  const DEPRECATED_PARENT_IDS = new Set(["library-hostel-transport", "service-providers-hub", "system-academic-engine"]);

  const EXTRA_SUBS = {
    "learner-attendance-management": sub("learner-attendance-management", "lamFocus", [
      ["lam-dashboard", "Attendance Dashboard", "lam-dashboard"],
      ["daily-register", "Daily Register", "daily-register"],
      ["attendance-database", "Learner Attendance Database", "attendance-database"],
      ["lesson-attendance", "Lesson Attendance Register", "lesson-attendance"],
      ["exam-attendance", "Examination Attendance", "exam-attendance"],
      ["cocurricular", "Co-Curricular Attendance", "cocurricular"],
      ["biometric-centre", "Biometric Attendance Centre", "biometric-centre"],
      ["command-centre", "Attendance Command Centre", "command-centre"],
      ["parent-notifications", "Parent Notification Centre", "parent-notifications"],
      ["corrections", "Attendance Corrections Centre", "corrections"],
      ["analytics", "Attendance Analytics", "analytics"],
      ["audit", "Attendance Audit Centre", "audit"],
      ["lam-visitors-register", "Visitors Digital Register", "visitors-digital-register"]
    ]),
    "staff-workforce-management": sub("staff-workforce-management", "swmFocus", [
      ["swm-clock-mgmt", "Clock In Clock Out Management", "clock-in-out-management"],
      ["teacher-clock", "Teacher Daily Clock-In & Clock-Out", "teacher-clock"],
      ["support-clock", "Support Staff Clock-In & Clock-Out", "support-clock"],
      ["swm-attendance-database", "Attendance Database", "attendance-database"],
      ["swm-biometric-centre", "Biometric Management Centre", "biometric-centre"],
      ["swm-command-centre", "Attendance Command Centre", "command-centre"],
      ["swm-corrections", "Attendance Corrections Centre", "corrections"],
      ["swm-analytics", "Workforce Analytics", "analytics"],
      ["swm-devices", "Device Monitoring Centre", "devices"],
      ["swm-audit", "Attendance Audit Centre", "audit"]
    ]),
    "assignments-hub": sub("assignments-hub", "assignmentsFocus", [
      ["assignments-weekend", "Weekend Assignments", "weekend"],
      ["assignments-mid-term", "Mid-Term Break Assignments", "mid-term"],
      ["assignments-holiday", "End-Term Holiday Assignments", "holiday"],
      ["assignments-remedial", "Remedial Assignments", "remedial"],
      ["assignments-projects", "Projects & Research Work", "projects"],
      ["assignments-notes", "Learning Notes Centre", "notes"],
      ["assignments-templates", "Assignment Templates", "templates"],
      ["assignments-audit", "Assignment Audit Trail", "audit"]
    ]),
    "vacancies-hub": sub("vacancies-hub", "vacanciesFocus", [
      ["vac-dashboard", "Vacancies Dashboard", "dashboard"],
      ["vac-declare", "Declaring Vacancies", "declare"],
      ["vac-advertisement", "Vacancy Advertisement", "advertisement"],
      ["vac-application-hub", "Applications Received", "application-hub"],
      ["vac-shortlisting", "Shortlisting", "shortlisting"],
      ["vac-vetting", "Vetting", "vetting"],
      ["vac-approving", "Approving", "approving"],
      ["vac-awarding", "Awarding of Letters", "awarding"],
      ["vac-application-process", "Application Processing", "application-process"],
      ["vac-audit", "Audit & Correspondence", "audit"]
    ]),
    "leave-recovery-hub": sub("leave-recovery-hub", "leaveFocus", [
      ["lto-leave-applications", "Leave Applications", "leave-applications"],
      ["lto-leave-handover", "Recovery & Handover", "leave-handover"],
      ["lto-leave-approvals", "Leave Approval Centre", "leave-approvals"],
      ["lto-leave-calendar", "Calendar", "leave-calendar"],
      ["lto-leave-balances", "Balance Management", "leave-balances"],
      ["lto-leave-analytics", "Analytics & Reports", "leave-analytics"]
    ]),
    "library-management": sub("library-management", "libraryFocus", [
      ["lib-catalog", "Library Catalog", "catalog"],
      ["lib-borrowing", "Borrowing", "borrowing"],
      ["lib-returns", "Returns", "returns"],
      ["lib-reports", "Library Reports", "reports"],
      ["lib-reservations", "Reservations", "reservations"],
      ["lib-fines", "Fines", "fines"],
      ["lib-digital-library", "Digital Library", "digital-library"],
      ["lib-ebooks", "E-Books", "ebooks"],
      ["lib-journals", "Journals", "journals"],
      ["lib-resource-tracking", "Resource Tracking", "resource-tracking"],
      ["lib-library-analytics", "Library Analytics", "library-analytics"]
    ]),
    "laboratory-management": sub("laboratory-management", "labFocus", [
      ["lab-resource-register", "Laboratory Resource Register", "resource-register"],
      ["lab-practical-requests", "Practical Resource Requests", "practical-requests"],
      ["lab-stock-movements", "Stock Movement Register", "stock-movements"],
      ["lab-reports", "Laboratory Reports", "reports"]
    ]),
    "ict-management": sub("ict-management", "ictFocus", [
      ["ict-duty-devotion", "Teachers on Duty & Devotion", "duty-devotion"],
      ["ict-assets", "ICT Assets", "assets"],
      ["ict-tickets", "ICT Tickets", "tickets"],
      ["ict-maintenance", "ICT Maintenance", "maintenance"],
      ["ict-reports", "ICT Reports", "reports"],
      ["ict-device-register", "Device Register", "device-register"],
      ["ict-software-register", "Software Register", "software-register"],
      ["ict-license-management", "License Management", "license-management"],
      ["ict-network-monitoring", "Network Monitoring", "network-monitoring"],
      ["ict-ict-approval", "ICT Approval", "ict-approval"],
      ["ict-helpdesk", "Helpdesk", "helpdesk"],
      ["ict-ict-security", "ICT Security", "ict-security"],
      ["ict-ict-analytics", "ICT Analytics", "ict-analytics"]
    ]),
    "hostel-management": sub("hostel-management", "hostelFocus", [
      ["hostel-dashboard", "Hostel Dashboard", "dashboard"],
      ["hostel-beds", "Bed Allocation", "beds"],
      ["hostel-requests", "Hostel Requests", "requests"],
      ["hostel-checkin", "Check-In", "checkin"],
      ["hostel-reports", "Hostel Reports", "reports"],
      ["hostel-dormitory-management", "Dormitory Management", "dormitory-management"],
      ["hostel-hostel-attendance", "Hostel Attendance", "hostel-attendance"],
      ["hostel-hostel-welfare", "Hostel Welfare", "hostel-welfare"],
      ["hostel-hostel-discipline", "Hostel Discipline", "hostel-discipline"],
      ["hostel-hostel-visitors", "Hostel Visitors", "hostel-visitors"]
    ]),
    "transport-management": sub("transport-management", "transportFocus", [
      ["transport-dashboard", "Transport Dashboard", "dashboard"],
      ["transport-routes", "Route Management", "routes"],
      ["transport-buses", "Bus Allocation", "buses"],
      ["transport-requests", "Transport Requests", "requests"],
      ["transport-reports", "Transport Reports", "reports"],
      ["transport-vehicle-register", "Vehicle Register", "vehicle-register"],
      ["transport-driver-register", "Driver Register", "driver-register"],
      ["transport-vehicle-tracking", "Vehicle Tracking", "vehicle-tracking"],
      ["transport-fuel-management", "Fuel Management", "fuel-management"],
      ["transport-transport-analytics", "Transport Analytics", "transport-analytics"]
    ]),
    "procurement-hub": sub("procurement-hub", "procurementFocus", [
      ["proc-dashboard", "Procurement Dashboard", "dashboard"],
      ["proc-planning", "Planning", "planning"],
      ["proc-requests", "Requests", "requests"],
      ["proc-quotations", "Quotations", "quotations"],
      ["proc-tenders", "Tender Management", "tenders"],
      ["proc-contracts", "Contract Management", "contracts"],
      ["proc-suppliers", "Supplier Management", "suppliers"],
      ["proc-purchase-orders", "Purchase Orders", "purchase-orders"],
      ["proc-grn", "Goods Received Notes", "grn"],
      ["proc-evaluation", "Evaluation Committee", "evaluation"],
      ["proc-reports", "Reports", "reports"],
      ["proc-audit", "Audit", "audit"],
      ["proc-approvals", "Approvals", "approvals"],
      ["proc-prequalified", "Prequalified Suppliers Registry", "prequalified"],
      ["proc-budget-allocation", "Budget Allocation", "budget-allocation"],
      ["proc-delivery-tracking", "Delivery Tracking", "delivery-tracking"],
      ["proc-payments", "Payments", "payments"]
    ]),
    "stores-inventory-management": sub("stores-inventory-management", "storesFocus", [
      ["stores-store-register", "Store Register", "store-register"],
      ["stores-stock-in", "Stock In", "stock-in"],
      ["stores-stock-out", "Stock Out", "stock-out"],
      ["stores-transfer", "Stock Transfer", "transfer"],
      ["stores-adjustment", "Stock Adjustment", "adjustment"],
      ["stores-disposal", "Stock Disposal", "disposal"]
    ]),
    "parent-management": sub("parent-management", "parentFocus", [
      ["parent-communication", "Parent Communication", "communication"],
      ["parent-meetings", "Parent Meetings", "meetings"],
      ["parent-engagement", "Parent Engagement", "engagement"]
    ]),
    "reporting-centre": sub("reporting-centre", "reportFocus", [
      ["report-academic", "Academic Reports", "academic"],
      ["report-attendance", "Attendance Reports", "attendance"],
      ["report-financial", "Financial Reports", "financial"],
      ["report-hr", "HR Reports", "hr"],
      ["report-security", "Security Reports", "security"],
      ["report-executive", "Executive Reports", "executive"]
    ]),
    "event-management": sub("event-management", "eventFocus", [
      ["event-meetings", "Meetings", "meetings"],
      ["event-sports", "Sports Events", "sports"],
      ["event-prize-giving", "Prize Giving", "prize-giving"],
      ["event-trips", "Educational Trips", "trips"],
      ["event-functions", "Functions", "functions"]
    ]),
    "hr-staff-hub": sub("hr-staff-hub", "hrStaffFocus", [
      ["hr-staff-dashboard", "HR Staff Dashboard", "dashboard"],
      ["hr-recruitment", "HR Recruitment", "recruitment"],
      ["hr-interviews", "Interviews", "interviews"],
      ["hr-appointment", "Appointment", "appointment"],
      ["hr-deployment", "Deployment", "deployment"],
      ["hr-promotions", "Promotions", "promotions"],
      ["hr-transfers", "Transfers", "transfers"],
      ["hr-staff-discipline", "Staff Discipline", "discipline"],
      ["hr-staff-development", "Staff Development", "development"],
      ["hr-succession-planning", "Succession Planning", "succession"],
      ["hr-workforce-analytics", "Workforce Analytics", "analytics"],
      ["hr-staff-exit", "Staff Exit", "exit"],
      ["hr-staff-appraisal", "Staff Appraisal", "staff-appraisal"]
    ]),
    "content-management": [
      { id: "gov-circulars", label: "Circulars & School Rules", targetModule: "content-management", options: { contentFocus: "circulars" } },
      { id: "gov-curriculum-content", label: "Curriculum Content", targetModule: "content-management", options: { contentFocus: "curriculum" } }
    ],
    "system-config": [
      { id: "sys-config-main", label: "System Configuration", targetModule: "system-config", options: { controlOrigin: true } },
      { id: "sys-config-diagnostics", label: "Diagnostics", targetModule: "system-config", options: { configFocus: "diagnostics" } }
    ]
  };

  const HUB_FORCE_REPLACE = new Set(Object.keys(EXTRA_SUBS));

  Object.entries(EXTRA_SUBS).forEach(([parentId, rows]) => {
    if (HUB_FORCE_REPLACE.has(parentId)) {
      SIDEBAR_SUBMODULES[parentId] = rows.slice();
      return;
    }
    if (!Array.isArray(SIDEBAR_SUBMODULES[parentId]) || !SIDEBAR_SUBMODULES[parentId].length) {
      SIDEBAR_SUBMODULES[parentId] = rows;
    } else {
      const seen = new Set(SIDEBAR_SUBMODULES[parentId].map((r) => r.id));
      rows.forEach((row) => {
        if (!seen.has(row.id)) SIDEBAR_SUBMODULES[parentId].push(row);
      });
    }
  });

  delete SIDEBAR_SUBMODULES["library-hostel-transport"];

  if (Array.isArray(SIDEBAR_SUBMODULES.admission)) {
    const ADMISSION_SUBS = [
      {
        id: "admission-stream-registration",
        label: "Institution Stream Registration",
        targetModule: "admission",
        options: { admissionFocus: "streams" }
      },
      { id: "admission-learners-registration", label: "Learners Registration", targetModule: "admission", options: { admissionFocus: "bio" } },
      { id: "admission-register", label: "Learners Register", targetModule: "admission", options: { admissionFocus: "register" } },
      { id: "admission-online-processing", label: "Admission Requests Hub", targetModule: "admission", options: { admissionFocus: "online-processing" } },
      { id: "admission-application-process", label: "Admission Application Process", targetModule: "admission", options: { admissionFocus: "application-process" } },
      { id: "admission-parent-guardian", label: "Parent/Guardian Register", targetModule: "admission", options: { admissionFocus: "parent-guardian" } },
      { id: "admission-learners-progression", label: "Learners Progression", targetModule: "admission", options: { admissionFocus: "progression" } },
      { id: "admission-form", label: "Admission Form", targetModule: "admission", options: { admissionFocus: "form" } },
      { id: "admission-letter", label: "Admission Letter", targetModule: "admission", options: { admissionFocus: "letter" } },
      { id: "admission-inactive-learners", label: "Exit Management", targetModule: "admission", options: { admissionFocus: "inactive-learners" } },
      { id: "admission-biometric", label: "Learner Biometric", targetModule: "admission", options: { admissionFocus: "biometric" } }
    ];
    SIDEBAR_SUBMODULES.admission = ADMISSION_SUBS;
  }

  if (Array.isArray(SIDEBAR_SUBMODULES["enterprise-security"])) {
    const secExtras = [
      { id: "sec-security-audit-institution", label: "Security Logs & Audit (Institution)", targetModule: "system-audit", options: { securityFocus: "logs-audit", usersScope: "institution" } },
      { id: "sec-login-logs-institution", label: "Login Logs (Institution)", targetModule: "system-audit", options: { securityFocus: "login-logs", usersScope: "institution" } },
      { id: "sec-users-enterprise", label: "Enterprise Users Directory", targetModule: "system-users-directory", options: { usersScope: "enterprise" }, roles: ["SUPER_SYSTEM_DEVELOPER"] },
      { id: "sec-soc", label: "Security Operations Centre", targetModule: "system-incident-response", options: { securityFocus: "soc" } },
      { id: "sec-compliance", label: "Compliance Centre", targetModule: "system-audit", options: { securityFocus: "compliance" } },
      { id: "sec-forensics", label: "Digital Forensics", targetModule: "system-incident-response", options: { securityFocus: "forensics" } }
    ];
    const seen = new Set(SIDEBAR_SUBMODULES["enterprise-security"].map((r) => r.id));
    secExtras.forEach((row) => {
      if (!seen.has(row.id)) SIDEBAR_SUBMODULES["enterprise-security"].push(row);
    });
  }

  if (Array.isArray(SIDEBAR_SUBMODULES["finance-fee-status"])) {
    const finExtras = [
      ["finance-billing", "Billing", "billing"],
      ["finance-invoicing", "Invoicing", "invoicing"],
      ["finance-receipts", "Receipts", "receipts"],
      ["finance-budgeting", "Budgeting", "budgeting"],
      ["finance-cashbook", "Cashbook", "cashbook"],
      ["finance-bank-reconciliation", "Bank Reconciliation", "bank-reconciliation"],
      ["finance-general-ledger", "General Ledger", "general-ledger"]
    ].map(([id, label, focus]) => ({
      id,
      label,
      targetModule: "finance-fee-status",
      options: { financeFocus: focus }
    }));
    const seen = new Set(SIDEBAR_SUBMODULES["finance-fee-status"].map((r) => r.id));
    finExtras.forEach((row) => {
      if (!seen.has(row.id)) SIDEBAR_SUBMODULES["finance-fee-status"].push(row);
    });
  }

  if (Array.isArray(SIDEBAR_SUBMODULES["communication-announcements"])) {
    const commExtras = [
      { id: "comms-center-sub", label: "Communication Center", targetModule: "comms-center" },
      { id: "comm-sms-centre", label: "SMS Centre", targetModule: "communication-messages", options: { commFocus: "sms" } },
      { id: "comm-email-centre", label: "Email Centre", targetModule: "communication-messages", options: { commFocus: "email" } },
      { id: "comm-circulars", label: "Circulars", targetModule: "communication-announcements", options: { commFocus: "circulars" } },
      { id: "comm-messaging", label: "Messaging Hub", targetModule: "communication-messages", options: { commFocus: "messaging" } }
    ];
    const seen = new Set(SIDEBAR_SUBMODULES["communication-announcements"].map((r) => r.id));
    commExtras.forEach((row) => {
      if (!seen.has(row.id)) SIDEBAR_SUBMODULES["communication-announcements"].push(row);
    });
  }

  if (Array.isArray(SIDEBAR_SUBMODULES["welfare-members"])) {
    const welfareExtras = [
      { id: "welfare-counselling-sessions", label: "Counselling Sessions", targetModule: "welfare-members", options: { welfareFocus: "counselling" } },
      { id: "welfare-referrals", label: "Referrals", targetModule: "welfare-members", options: { welfareFocus: "referrals" } },
      { id: "welfare-follow-up", label: "Follow-Up", targetModule: "welfare-members", options: { welfareFocus: "follow-up" } },
      { id: "welfare-welfare-cases", label: "Welfare Cases", targetModule: "welfare-members", options: { welfareFocus: "cases" } }
    ];
    const seen = new Set(SIDEBAR_SUBMODULES["welfare-members"].map((r) => r.id));
    welfareExtras.forEach((row) => {
      if (!seen.has(row.id)) SIDEBAR_SUBMODULES["welfare-members"].push(row);
    });
  }

  if (Array.isArray(SIDEBAR_SUBMODULES["governance-hub"])) {
    const govExtras = [
      { id: "gov-circulars", label: "Circulars & School Rules", targetModule: "content-management", options: { contentFocus: "circulars" } }
    ];
    const seen = new Set(SIDEBAR_SUBMODULES["governance-hub"].map((r) => r.id));
    govExtras.forEach((row) => {
      if (!seen.has(row.id)) SIDEBAR_SUBMODULES["governance-hub"].push(row);
    });
  }

  if (typeof isEnterpriseParentVisible === "function" && !isEnterpriseParentVisible.__imisRestorePatched) {
    const _origParentVisible = isEnterpriseParentVisible;
    global.isEnterpriseParentVisible = function patchedParentVisible(parentId = "") {
      if (DEPRECATED_PARENT_IDS.has(String(parentId || ""))) return false;
      return _origParentVisible(parentId);
    };
    global.isEnterpriseParentVisible.__imisRestorePatched = true;
  }

  if (typeof buildEnterpriseSidebar === "function" && !buildEnterpriseSidebar.__imisRestorePatched) {
    const _origBuildSidebar = buildEnterpriseSidebar;
    global.buildEnterpriseSidebar = function patchedBuildSidebar() {
      _origBuildSidebar();
      const fp = document.getElementById("dashUiFingerprint");
      if (fp) {
        fp.textContent = "";
        fp.setAttribute("hidden", "true");
      }
    };
    global.buildEnterpriseSidebar.__imisRestorePatched = true;
  }

  if (typeof loadDashboard === "function" && !loadDashboard.__imisRestorePatched) {
    const _origLoadDashboard = loadDashboard;
    global.loadDashboard = async function patchedLoadDashboard(options = {}) {
      const result = await _origLoadDashboard(options);
      if (global.IMIS_ANALYTICS_PLATFORM) global.IMIS_ANALYTICS_PLATFORM.active = true;
      return result;
    };
    global.loadDashboard.__imisRestorePatched = true;
  }

  if (typeof MODULE_KEY_BY_ID === "object") {
    const keyMap = {
      "learner-attendance-management": "attendance",
      "staff-workforce-management": "attendance",
      "assignments-hub": "cbc-curriculum-editor",
      "vacancies-hub": "hr-recruitment",
      "hr-staff-hub": "hr-leave",
      "leave-recovery-hub": "hr-leave",
      "library-management": "learner-materials",
      "laboratory-management": "learner-materials",
      "ict-management": "learner-materials",
      "hostel-management": "learner-materials",
      "transport-management": "learner-materials",
      "procurement-hub": "finance-procurement",
      "stores-inventory-management": "finance-procurement",
      "parent-management": "admission",
      "reporting-centre": "registers-records",
      "event-management": "communication-announcements",
      "content-management": "laws",
      "gov-circulars": "laws"
    };
    Object.assign(MODULE_KEY_BY_ID, keyMap);
  }

  if (typeof MODULE_DESCRIPTIONS === "object") {
    Object.assign(MODULE_DESCRIPTIONS, {
      "learner-attendance-management": "Learner attendance, daily register, lesson attendance, biometric centre, and analytics.",
      "staff-workforce-management": "Staff clock-in/out, workforce attendance database, devices, and analytics.",
      "assignments-hub": "Weekend, holiday, project assignments, learning notes, and templates.",
      "vacancies-hub": "Declare, advertise, process, shortlist, vet, approve, and award vacancy applications.",
      "hr-staff-hub": "HR staff lifecycle — recruitment, deployment, promotions, transfers, and analytics.",
      "leave-recovery-hub": "Leave applications, approvals, calendar, balances, handover, and analytics.",
      "library-management": "Library catalog, borrowing, returns, digital resources, and analytics.",
      "laboratory-management": "Laboratory resources, practical requests, stock movements, and safety.",
      "ict-management": "ICT assets, tickets, maintenance, licenses, network monitoring, and helpdesk.",
      "hostel-management": "Hostel beds, check-in, welfare, discipline, visitors, and reports.",
      "transport-management": "Routes, buses, drivers, fuel, vehicle tracking, and analytics.",
      "procurement-hub": "Procurement planning, tenders, suppliers, purchase orders, GRN, and audit.",
      "stores-inventory-management": "Store register, stock in/out, transfers, adjustments, and disposal.",
      "parent-management": "Parent communication, meetings, and engagement with guardians.",
      "reporting-centre": "Academic, attendance, financial, HR, security, and executive reports.",
      "event-management": "Meetings, sports, prize giving, trips, and school functions.",
      "content-management": "Circulars, school rules, and curriculum content management."
    });
  }

  const HUB_ROUTES = [
    ["management-staff-service", () => global.renderUsersProfileHub],
    ["vacancies-hub", () => global.IMIS_VACANCIES_HUB?.renderVacanciesHub],
    ["assignments-hub", () => global.IMIS_ASSIGNMENTS_HUB?.renderAssignmentsHub],
    ["learner-attendance-management", () => global.IMIS_LEARNER_ATTENDANCE_HUB?.renderLearnerAttendanceHub],
    ["staff-workforce-management", () => global.IMIS_STAFF_WORKFORCE_HUB?.renderStaffWorkforceHub],
    ["library-management", () => global.IMIS_LIBRARY_HUB?.renderLibraryHub],
    ["laboratory-management", () => global.IMIS_LABORATORY_HUB?.renderLaboratoryHub],
    ["ict-management", () => global.IMIS_ICT_HUB?.renderIctHub],
    ["hostel-management", () => global.IMIS_HOSTEL_HUB?.renderHostelHub],
    ["transport-management", () => global.IMIS_TRANSPORT_HUB?.renderTransportHub],
    ["procurement-hub", () => global.IMIS_PROCUREMENT?.renderProcurementHub],
    ["leave-recovery-hub", () => global.renderLeaveRecoveryHub || global.IMIS_LEAVE_RECOVERY_HUB?.renderLeaveRecoveryHub || global.IMIS_LEAVE_RECOVERY?.renderLeaveRecoveryHub],
    ["parent-management", () => global.IMIS_PARENT_MANAGEMENT_HUB?.renderParentManagementHub],
  ];

  const GAP_HUB_CONFIG = {
    "parent-management": { focusKey: "parentFocus", defaultFocus: "communication", title: "Parent Management", subIdPrefix: "parent" },
    "reporting-centre": { focusKey: "reportFocus", defaultFocus: "academic", title: "Reporting Centre", subIdPrefix: "report" },
    "event-management": { focusKey: "eventFocus", defaultFocus: "meetings", title: "Event Management", subIdPrefix: "event" },
    "stores-inventory-management": { focusKey: "storesFocus", defaultFocus: "store-register", title: "Stores & Inventory Management", subIdPrefix: "stores" },
    "hr-staff-hub": { focusKey: "hrStaffFocus", defaultFocus: "dashboard", title: "HR Staff Hub", subIdPrefix: "hr-staff",
      submodules: {
        "staff-appraisal": { title: "Staff Appraisal", subtitle: "Appraisal cycles, due dates, scores — feeds HR dashboard widgets." }
      }
    },
    "content-management": { focusKey: "contentFocus", defaultFocus: "circulars", title: "Circulars & School Rules", subIdPrefix: "cms" }
  };

  if (typeof openModule === "function" && !openModule.__imisEnterpriseRestorePatched) {
    const originalOpenModule = openModule;
    const patched = async function patchedOpenModule(targetModule, options = {}) {
      try {
        for (const [modId, getFn] of HUB_ROUTES) {
          if (targetModule === modId) {
            const fn = getFn();
            if (typeof fn === "function") return fn(options);
          }
        }
        if (targetModule === "content-management" && typeof global.renderContentManagementHub === "function") {
          return global.renderContentManagementHub(options);
        }
        const gapCfg = GAP_HUB_CONFIG[targetModule];
        if (gapCfg && global.IMIS_MODULE_GAP_HUB?.renderModuleGapHub) {
          return global.IMIS_MODULE_GAP_HUB.renderModuleGapHub(targetModule, options, gapCfg);
        }
        return originalOpenModule(targetModule, options);
      } catch (error) {
        console.error("[IMIS] openModule failed:", targetModule, error);
        global.imisNotify?.(error?.message || "Module failed to open.", "error");
        throw error;
      }
    };
    patched.__imisEnterpriseRestorePatched = true;
    global.openModule = patched;
    if (typeof window !== "undefined") window.openModule = patched;
  }

  function refreshSidebarIfReady() {
    if (typeof bindSidebar === "function") {
      bindSidebar();
    } else if (typeof buildEnterpriseSidebar === "function") {
      buildEnterpriseSidebar();
    }
    if (typeof global.IMIS_PHASE1?.syncNavGroups === "function") global.IMIS_PHASE1.syncNavGroups();
    else if (typeof global.syncPhase1NavGroups === "function") global.syncPhase1NavGroups();
  }

  global.IMIS_ENTERPRISE_MODULES_RESTORE = {
    REV: "rev413-pre-cleanup-module-restore",
    parentCount: ENTERPRISE_PARENT_MODULES.length,
    refreshSidebarIfReady
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", refreshSidebarIfReady, { once: true });
  } else {
    refreshSidebarIfReady();
  }

  global.addEventListener("imis-portal-context-ready", refreshSidebarIfReady);
  global.addEventListener("imis-enterprise-dashboard-refresh", refreshSidebarIfReady);
})(typeof window !== "undefined" ? window : globalThis);
