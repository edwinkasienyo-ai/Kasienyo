/**
 * IMIS Examination & Assessment — Enterprise menu registry (rev327).
 * Backend-only modules remain operational; hidden from sidebar via backendOnly flag.
 */
(function (global) {
  const FOCUS_ORDER = [
    { key: "batch-generation", label: "Exam Batch Generation", icon: "fa-barcode" },
    { key: "exam-planning", label: "Examination Planning", icon: "fa-calendar-check" },
    { key: "session-reporting", label: "In-session Management", icon: "fa-clipboard-list" },
    { key: "exam-generation", label: "Exam Generation", icon: "fa-wand-magic-sparkles" }
  ];

  /** Removed entirely from Examination & Assessment UI (marks live in Assessment & Academic). */
  const PURGED_FOCUS_KEYS = new Set(["marking-entry", "results-processing", "analytics"]);
  const PURGED_GROUPS = new Set([
    "Exam Entry and Result Processing",
    "Results Processing",
    "Analytics"
  ]);

  /** Emergency marks mode — only lightweight entry modules + learner registers. */
  const EMERGENCY_MARKS_MODE = false;

  const EMERGENCY_VISIBLE_TABS = new Set([
    "emergency-marks-entry",
    "generate-zonal-script",
    "exam-learners-registration",
    "exam-nominal-roll"
  ]);

  /** Only these exam tabs appear in the Examination & Assessment sidebar (rev346). */
  const FULL_VISIBLE_SIDEBAR_TABS = new Set([
    "exam-planning-curriculum",
    "exam-planning-curriculum-database",
    "assessment-mapping",
    "batch-number-database",
    "exam-timetabling",
    "timetabling-database",
    "room-seating",
    "room-seating-database",
    "exam-marking-authorization",
    "marking-auth-database",
    "exam-entry-authorization",
    "entry-auth-database",
    "exam-registration",
    "session-setup-database",
    "exam-learners-registration",
    "exam-nominal-roll",
    "question-bank",
    "question-bank-database",
    "answer-sheet-bank",
    "ai-exam-generator",
    "exam-generation",
    "exam-database",
    "marking-scheme",
    "exam-paper-design",
    "exam-paper-design-biodata"
  ]);

  const VISIBLE_SIDEBAR_TABS = EMERGENCY_MARKS_MODE ? EMERGENCY_VISIBLE_TABS : FULL_VISIBLE_SIDEBAR_TABS;

  /** Removed from sidebar — handled inside Timetabling workflow */
  const HIDDEN_PLANNING_TABS = new Set(["invigilation"]);

  /** Visible only to Ministry / Super System Developer */
  const SUPER_ANALYTICS_ROLES = ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "MOD"];

  /** Operational but hidden from sidebar — backend services */
  const BACKEND_ONLY_TABS = new Set([
    "dashboard-integration",
    "settings",
    "workflow",
    "approval-matrix",
    "workflow-orchestration",
    "assessment-lifecycle",
    "competency-evidence",
    "dependency-engine",
    "event-bus",
    "collaboration",
    "paper-balancing",
    "security-classification",
    "api-center",
    "integration",
    "security-center",
    "backup-center",
    "recovery",
    "audit-center",
    "marketplace",
    "configuration",
    "curriculum-mapping",
    "assessment-framework",
    "data-quality",
    "operations-center",
    "enterprise-search",
    "exposure-control",
    "intervention-management",
    "learner-growth",
    "report-templates",
    "document-generation",
    "print-management",
    "workflow-governance"
  ]);

  /** Removed from Examination UI — backend-only / deprecated pillars */
  const REMOVED_EXAM_TABS = new Set([
    "archives", "exam-repository", "result-repository", "assessment-repository", "script-repository",
    "batch-status", "exam-entry", "entry-trail", "emergency-marks-entry", "generate-zonal-script", "verification",
    "moderation", "la-teachers-register", "class-teachers-register",
    "cbc-center", "competency-tracking", "portfolio-mgmt", "continuous-assessment",
    "competency-evidence-repository", "cbc-progression-tracker", "learner-mastery-tracker",
    "parent-comm", "learner-comm", "teacher-comm", "sms-results-publishing",
    "email-results-publishing", "parent-results-portal",
    "analytics", "cbc-analytics", "competency-analytics", "institutional-analytics",
    "department-analytics", "teacher-analytics", "learner-analytics", "assessment-trend-analytics",
    "risk-prediction-analytics", "county-analytics", "national-analytics", "national-benchmarking",
    "ai-assistant", "ai-marking", "ai-moderation", "ai-predictor", "ai-risk", "ai-comments",
    "ai-report-writer", "ai-blueprint-generator", "ai-competency-analyzer", "ai-intervention-generator",
    "promotion", "department-analysis", "bulk-operations-center", "data-validation-engine",
    "exam-results-hub", "merit-list", "final-merit-list", "result-database", "subject-analysis",
    "stream-analysis", "learner-result-scripts", "report-cards", "gradebook", "ranking", "position",
    "results-processing", "exam-malpractice", "assessment-intelligence-centre",
    "assessment-analytics-dashboard", "examination-analytics-dashboard"
  ]);
  REMOVED_EXAM_TABS.forEach((tab) => BACKEND_ONLY_TABS.add(tab));

  function isPurgedModule(mod) {
    if (!mod) return true;
    if (PURGED_FOCUS_KEYS.has(mod.focusKey)) return true;
    if (PURGED_GROUPS.has(mod.group)) return true;
    return false;
  }

  const GROUP_ORDER = FOCUS_ORDER.map((f) => f.label);

  function mod(partial) {
    return {
      handler: "workspace",
      backendOnly: BACKEND_ONLY_TABS.has(partial.examTab),
      ...partial
    };
  }

  const MODULES = [
    /* ── 1. DASHBOARD ── */
    mod({ id: "exam-dashboard", label: "Dashboard", examTab: "dashboard", group: "Dashboard", focusKey: "dashboard", icon: "fa-gauge-high", backendOnly: true }),
    mod({ id: "exam-command-center", label: "Examination Command Center", examTab: "exam-command-center", group: "Dashboard", focusKey: "dashboard", icon: "fa-tower-broadcast", backendOnly: true }),
    mod({ id: "exam-achievement-dashboard", label: "Achievement Level Dashboard", examTab: "outcome-engine", group: "Dashboard", focusKey: "dashboard", icon: "fa-star", backendOnly: true }),
    mod({ id: "exam-cbc-competency-dashboard", label: "CBC Competency Dashboard", examTab: "cbc-competency-dashboard", group: "Dashboard", focusKey: "dashboard", icon: "fa-bullseye", backendOnly: true }),

    /* ── 2. EXAMINATION PLANNING ── */
    mod({ id: "exam-planning-curriculum", label: "Curriculum Design", examTab: "exam-planning-curriculum", group: "Examination Planning", focusKey: "exam-planning", icon: "fa-book-open", menuOrder: 10 }),
    mod({ id: "exam-planning-curriculum-database", label: "Curriculum Database", examTab: "exam-planning-curriculum-database", group: "Examination Planning", focusKey: "exam-planning", icon: "fa-database", menuOrder: 20 }),
    mod({ id: "exam-ai-auto-timetable", label: "AI Auto Timetable", examTab: "exam-ai-auto-timetable", group: "Examination Planning", focusKey: "exam-planning", icon: "fa-wand-magic-sparkles", menuOrder: 30, backendOnly: true }),
    mod({ id: "exam-room-seating", label: "Room & Seating Arrangement", examTab: "room-seating", group: "Examination Planning", focusKey: "exam-planning", icon: "fa-chair", menuOrder: 40 }),
    mod({ id: "exam-room-seating-database", label: "Room & Seating Database", examTab: "room-seating-database", group: "Examination Planning", focusKey: "exam-planning", icon: "fa-database", menuOrder: 41 }),

    /* ── 3. IN-SESSION MANAGEMENT ── */
    mod({ id: "exam-assessment-mapping", label: "Exam Batch Generation", examTab: "assessment-mapping", group: "Exam Batch Generation", focusKey: "batch-generation", icon: "fa-barcode", menuOrder: 1 }),
    mod({ id: "exam-batch-database", label: "Batch Database", examTab: "batch-number-database", group: "In-session Management", focusKey: "session-reporting", icon: "fa-database", menuOrder: 15 }),
    mod({ id: "exam-timetabling", label: "Timetabling", examTab: "exam-timetabling", group: "In-session Management", focusKey: "session-reporting", icon: "fa-clock", menuOrder: 20 }),
    mod({ id: "exam-timetabling-database", label: "Timetabling Database", examTab: "timetabling-database", group: "In-session Management", focusKey: "session-reporting", icon: "fa-database", menuOrder: 21 }),
    mod({ id: "exam-marking-authorization", label: "Marking Authorization", examTab: "exam-marking-authorization", group: "In-session Management", focusKey: "session-reporting", icon: "fa-user-check", menuOrder: 25 }),
    mod({ id: "exam-mark-auth-database", label: "Marking Auth Database", examTab: "marking-auth-database", group: "In-session Management", focusKey: "session-reporting", icon: "fa-database", menuOrder: 26 }),
    mod({ id: "exam-entry-authorization", label: "Entry Authorization", examTab: "exam-entry-authorization", group: "In-session Management", focusKey: "session-reporting", icon: "fa-keyboard", menuOrder: 27 }),
    mod({ id: "exam-entry-auth-database", label: "Entry Auth Database", examTab: "entry-auth-database", group: "In-session Management", focusKey: "session-reporting", icon: "fa-database", menuOrder: 28 }),
    mod({ id: "exam-registration", label: "Session Setup", examTab: "exam-registration", group: "In-session Management", focusKey: "session-reporting", icon: "fa-id-card", menuOrder: 30 }),
    mod({ id: "exam-session-setup-database", label: "Session Setup Database", examTab: "session-setup-database", group: "In-session Management", focusKey: "session-reporting", icon: "fa-database", menuOrder: 32 }),
    mod({ id: "exam-learners-registration", label: "Learner Reporting", examTab: "exam-learners-registration", group: "In-session Management", focusKey: "session-reporting", icon: "fa-user-plus", menuOrder: 35 }),
    mod({ id: "exam-nominal-roll", label: "Learners Nominal Roll", examTab: "exam-nominal-roll", group: "In-session Management", focusKey: "session-reporting", icon: "fa-list-ol", menuOrder: 40 }),

    /* ── 4. EXAM GENERATION ── */
    mod({ id: "exam-question-bank", label: "Question Bank", examTab: "question-bank", group: "Exam Generation", focusKey: "exam-generation", icon: "fa-book", menuOrder: 10 }),
    mod({ id: "exam-question-bank-database", label: "Question Bank Database", examTab: "question-bank-database", group: "Exam Generation", focusKey: "exam-generation", icon: "fa-database", menuOrder: 11 }),
    mod({ id: "exam-ai-exam-generator", label: "AI Exam Generator", examTab: "ai-exam-generator", group: "Exam Generation", focusKey: "exam-generation", icon: "fa-robot", menuOrder: 20 }),
    mod({ id: "exam-generation-module", label: "Examination Generation", examTab: "exam-generation", group: "Exam Generation", focusKey: "exam-generation", icon: "fa-wand-magic-sparkles", menuOrder: 30 }),
    mod({ id: "exam-database", label: "Exam Database", examTab: "exam-database", group: "Exam Generation", focusKey: "exam-generation", icon: "fa-folder-open", menuOrder: 31 }),
    mod({ id: "exam-marking-scheme", label: "Marking Scheme Generation", examTab: "marking-scheme", group: "Exam Generation", focusKey: "exam-generation", icon: "fa-list-check", menuOrder: 40 }),
    mod({ id: "exam-answer-sheet-bank", label: "Answer Sheet Bank", examTab: "answer-sheet-bank", group: "Exam Generation", focusKey: "exam-generation", icon: "fa-file-lines", menuOrder: 45 }),
    mod({ id: "exam-paper-design", label: "Exam Paper Design", examTab: "exam-paper-design", group: "Exam Generation", focusKey: "exam-generation", icon: "fa-pen-ruler", menuOrder: 50 }),
    mod({ id: "exam-paper-design-biodata", label: "Exam Paper Design Biodata", examTab: "exam-paper-design-biodata", group: "Exam Generation", focusKey: "exam-generation", icon: "fa-id-badge", menuOrder: 51 }),

    /* ── 6. CBC ASSESSMENT (removed from UI) ── */
    mod({ id: "exam-cbc-center", label: "CBC Assessment Center", examTab: "cbc-center", group: "CBC Assessment", focusKey: "cbc-assessment", icon: "fa-certificate", backendOnly: true }),
    mod({ id: "exam-competency-tracking", label: "Competency Tracking Center", examTab: "competency-tracking", group: "CBC Assessment", focusKey: "cbc-assessment", icon: "fa-bullseye", backendOnly: true }),
    mod({ id: "exam-portfolio", label: "Portfolio Assessment", examTab: "portfolio-mgmt", group: "CBC Assessment", focusKey: "cbc-assessment", icon: "fa-folder-open", backendOnly: true }),
    mod({ id: "exam-continuous", label: "Continuous Assessment", examTab: "continuous-assessment", group: "CBC Assessment", focusKey: "cbc-assessment", icon: "fa-repeat", backendOnly: true }),
    mod({ id: "exam-competency-evidence-repo", label: "Competency Evidence Repository", examTab: "competency-evidence-repository", group: "CBC Assessment", focusKey: "cbc-assessment", icon: "fa-vault", backendOnly: true }),
    mod({ id: "exam-cbc-progression", label: "CBC Progression Tracker", examTab: "cbc-progression-tracker", group: "CBC Assessment", focusKey: "cbc-assessment", icon: "fa-stairs", backendOnly: true }),
    mod({ id: "exam-learner-mastery", label: "Learner Mastery Tracker", examTab: "learner-mastery-tracker", group: "CBC Assessment", focusKey: "cbc-assessment", icon: "fa-user-graduate", backendOnly: true }),

    /* ── 7. COMMUNICATION (removed from UI) ── */
    mod({ id: "exam-parent-comm", label: "Parent Communication Center", examTab: "parent-comm", group: "Communication", focusKey: "communication", icon: "fa-people-roof", backendOnly: true }),
    mod({ id: "exam-learner-comm", label: "Learner Communication Center", examTab: "learner-comm", group: "Communication", focusKey: "communication", icon: "fa-user-graduate", backendOnly: true }),
    mod({ id: "exam-teacher-comm", label: "Teacher Communication Center", examTab: "teacher-comm", group: "Communication", focusKey: "communication", icon: "fa-chalkboard-user", backendOnly: true }),
    mod({ id: "exam-sms-results", label: "SMS Results Publishing", examTab: "sms-results-publishing", group: "Communication", focusKey: "communication", icon: "fa-comment-sms", backendOnly: true }),
    mod({ id: "exam-email-results", label: "Email Results Publishing", examTab: "email-results-publishing", group: "Communication", focusKey: "communication", icon: "fa-envelope", backendOnly: true }),
    mod({ id: "exam-parent-results-portal", label: "Parent Results Portal", examTab: "parent-results-portal", group: "Communication", focusKey: "communication", icon: "fa-globe", backendOnly: true }),

    /* ── 9. AI ACADEMIC INTELLIGENCE (removed from UI) ── */
    mod({ id: "exam-ai-assistant", label: "AI Academic Intelligence Center", examTab: "ai-assistant", group: "AI Academic Intelligence", focusKey: "ai-intelligence", icon: "fa-brain", backendOnly: true }),
    mod({ id: "exam-ai-marking", label: "AI Marking Assistant", examTab: "ai-marking", group: "AI Academic Intelligence", focusKey: "ai-intelligence", icon: "fa-wand-magic", backendOnly: true }),
    mod({ id: "exam-ai-moderation", label: "AI Moderation Assistant", examTab: "ai-moderation", group: "AI Academic Intelligence", focusKey: "ai-intelligence", icon: "fa-scale-unbalanced", backendOnly: true }),
    mod({ id: "exam-ai-predictor", label: "AI Performance Predictor", examTab: "ai-predictor", group: "AI Academic Intelligence", focusKey: "ai-intelligence", icon: "fa-chart-line", backendOnly: true }),
    mod({ id: "exam-ai-risk", label: "AI Risk Learner Detector", examTab: "ai-risk", group: "AI Academic Intelligence", focusKey: "ai-intelligence", icon: "fa-user-xmark", backendOnly: true }),
    mod({ id: "exam-ai-comments", label: "AI Comment Generator", examTab: "ai-comments", group: "AI Academic Intelligence", focusKey: "ai-intelligence", icon: "fa-comment-dots", backendOnly: true }),
    mod({ id: "exam-ai-report-writer", label: "AI Report Writer", examTab: "ai-report-writer", group: "AI Academic Intelligence", focusKey: "ai-intelligence", icon: "fa-file-lines", backendOnly: true }),
    mod({ id: "exam-ai-blueprint", label: "AI Exam Blueprint Generator", examTab: "ai-blueprint-generator", group: "AI Academic Intelligence", focusKey: "ai-intelligence", icon: "fa-diagram-project", backendOnly: true }),
    mod({ id: "exam-ai-competency", label: "AI Competency Analyzer", examTab: "ai-competency-analyzer", group: "AI Academic Intelligence", focusKey: "ai-intelligence", icon: "fa-microscope", backendOnly: true }),
    mod({ id: "exam-ai-intervention", label: "AI Intervention Generator", examTab: "ai-intervention-generator", group: "AI Academic Intelligence", focusKey: "ai-intelligence", icon: "fa-hand-holding-heart", backendOnly: true }),

    /* ── 10. EXAM ARCHIVES (removed from UI) ── */
    mod({ id: "exam-archives", label: "Archives Center", examTab: "archives", group: "Exam Archives", focusKey: "exam-archives", icon: "fa-box-archive", backendOnly: true }),
    mod({ id: "exam-repository", label: "Exam Repository", examTab: "exam-repository", group: "Exam Archives", focusKey: "exam-archives", icon: "fa-folder-tree", backendOnly: true }),
    mod({ id: "exam-result-repository", label: "Result Repository", examTab: "result-repository", group: "Exam Archives", focusKey: "exam-archives", icon: "fa-table-list", backendOnly: true }),
    mod({ id: "exam-assessment-repository", label: "Assessment Repository", examTab: "assessment-repository", group: "Exam Archives", focusKey: "exam-archives", icon: "fa-database", backendOnly: true }),
    mod({ id: "exam-script-repository", label: "Script Repository", examTab: "script-repository", group: "Exam Archives", focusKey: "exam-archives", icon: "fa-file-lines", backendOnly: true }),

    /* ── BACKEND-ONLY (hidden menu, still routable) ── */
    mod({ id: "exam-workflow-governance", label: "Workflow Governance Center", examTab: "workflow", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-approval-matrix", label: "Approval Matrix Center", examTab: "approval-matrix", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-dashboard-integration", label: "Dashboard Integration Center", examTab: "dashboard-integration", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-settings", label: "Settings Center", examTab: "settings", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-workflow-orchestration", label: "Workflow Orchestration Engine", examTab: "workflow-orchestration", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-assessment-lifecycle", label: "Assessment Lifecycle Engine", examTab: "assessment-lifecycle", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-competency-evidence", label: "Competency Evidence Engine", examTab: "competency-evidence", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-data-quality", label: "Data Quality Engine", examTab: "data-quality", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-dependency-engine", label: "Assessment Dependency Engine", examTab: "dependency-engine", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-event-bus", label: "Examination Event Bus", examTab: "event-bus", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-collaboration", label: "Assessment Collaboration Engine", examTab: "collaboration", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-paper-balancing", label: "Smart Paper Balancing", examTab: "paper-balancing", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-security-classification", label: "Exam Security Classification", examTab: "security-classification", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-api-center", label: "API Center", examTab: "api-center", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-integration", label: "Integration Center", examTab: "integration", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-security-center", label: "Security Center", examTab: "security-center", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-backup", label: "Backup Center", examTab: "backup-center", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-recovery", label: "Recovery Center", examTab: "recovery", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-audit-center", label: "Examination Audit Center", examTab: "audit-center", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-marketplace", label: "Assessment Factory Marketplace", examTab: "marketplace", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-configuration", label: "Examination Configuration", examTab: "configuration", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-curriculum-mapping", label: "Curriculum Mapping", examTab: "curriculum-mapping", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-assessment-framework", label: "Assessment Framework", examTab: "assessment-framework", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-operations-center", label: "Examination Operations Center", examTab: "operations-center", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-enterprise-search", label: "Enterprise Search Engine", examTab: "enterprise-search", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-exposure-control", label: "Question Exposure Control", examTab: "exposure-control", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-version-control", label: "Exam Version Control", examTab: "version-control", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-offline", label: "Offline Assessment Center", examTab: "offline-assessment", group: "Backend", focusKey: "backend", backendOnly: true }),
    mod({ id: "exam-external-integration", label: "External Exam Integration", examTab: "external-exam-integration", group: "Backend", focusKey: "backend", backendOnly: true })
  ];

  const byExamTab = new Map(MODULES.map((m) => [m.examTab, m]));
  const byId = new Map(MODULES.map((m) => [m.id, m]));

  function resolveFocusKey(mod) {
    if (mod.focusKey) return mod.focusKey;
    return "dashboard";
  }

  function isMenuVisible(mod) {
    if (isPurgedModule(mod)) return false;
    if (mod.backendOnly || BACKEND_ONLY_TABS.has(mod.examTab)) return false;
    if (mod.focusKey === "backend") return false;
    if (HIDDEN_PLANNING_TABS.has(mod.examTab)) return false;
    if (EMERGENCY_MARKS_MODE && !EMERGENCY_VISIBLE_TABS.has(mod.examTab)) return false;
    return true;
  }

  function normalizeRoleKey(role) {
    if (typeof global.normalizeRoleKey === "function") {
      return global.normalizeRoleKey(role);
    }
    let base = String(role || "").trim().toUpperCase().replace(/[\s/\-]+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
    const aliases = {
      HOI: "HEAD_OF_INSTITUTION",
      PRINCIPAL: "HEAD_OF_INSTITUTION",
      DEPUTY_PRINCIPAL: "DEPUTY_HEAD_OF_INSTITUTION",
      DIRECTOR_OF_STUDY: "DIRECTOR_OF_STUDIES",
      DOS: "DIRECTOR_OF_STUDIES",
      EXAM_OFFICER: "EXAMINATION_OFFICER",
      ADMINISTRATOR: "ADMIN"
    };
    if (aliases[base]) return aliases[base];
    if (base.includes("DIRECTOR") && base.includes("STUD")) return "DIRECTOR_OF_STUDIES";
    return base;
  }

  function isModuleRoleAllowed(mod) {
    const actor = normalizeRoleKey(global.portalContext?.role || global.dashboardAuthenticatedRoleHint || "");
    if (["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "HEAD_OF_INSTITUTION", "HEAD_OF_INSTITUTION_2", "ICT_MANAGER", "ADMIN", "DEPUTY_HEAD_OF_INSTITUTION", "DIRECTOR_OF_STUDIES", "EXAMINATION_OFFICER"].includes(actor)) {
      return true;
    }
    if (!mod.roles?.length) return true;
    if (!actor) return false;
    return mod.roles.some((r) => normalizeRoleKey(r) === actor);
  }

  function getRightsMatrixSubmodules() {
    const out = [];
    FOCUS_ORDER.forEach((focus) => {
      const items = MODULES.filter((m) => {
        if (m.backendOnly || BACKEND_ONLY_TABS.has(m.examTab)) return false;
        if (HIDDEN_PLANNING_TABS.has(m.examTab)) return false;
        if (resolveFocusKey(m) !== focus.key) return false;
        return VISIBLE_SIDEBAR_TABS.has(m.examTab);
      }).sort((a, b) => (a.menuOrder ?? 999) - (b.menuOrder ?? 999));
      if (!items.length) return;
      out.push({
        id: `exam-focus-${focus.key}`,
        groupLabel: focus.label,
        rightsSubgroup: true
      });
      items.forEach((m) => {
        out.push({
          id: m.id,
          label: m.label,
          targetModule: "system-cbc-editor",
          options: { examTab: m.examTab, focusKey: resolveFocusKey(m) },
          rightsLeaf: true
        });
      });
    });
    return out;
  }

  function getSidebarSubmodules() {
    const out = [];
    let lastFocus = "";
    FOCUS_ORDER.forEach((focus) => {
      const items = MODULES.filter(
        (m) => isMenuVisible(m) && resolveFocusKey(m) === focus.key && isModuleRoleAllowed(m)
      ).sort((a, b) => (a.menuOrder ?? 999) - (b.menuOrder ?? 999));
      if (!items.length) return;
      if (focus.key !== lastFocus) {
        out.push({ id: `exam-focus-${focus.key}`, groupLabel: focus.label, icon: focus.icon });
        lastFocus = focus.key;
      }
      let lastSection = "";
      items.forEach((m) => {
        if (m.sectionLabel && m.sectionLabel !== lastSection) {
          out.push({
            id: `exam-section-${focus.key}-${String(m.sectionLabel).replace(/\s+/g, "-").toLowerCase()}`,
            groupLabel: m.sectionLabel,
            icon: "fa-folder-open"
          });
          lastSection = m.sectionLabel;
        }
        out.push({
          id: m.id,
          label: m.label,
          icon: m.icon || "fa-circle-dot",
          targetModule: "system-cbc-editor",
          options: { examTab: m.examTab, focusKey: resolveFocusKey(m) },
          roles: m.roles || undefined
        });
      });
    });
    return out;
  }

  function getLegacyTabs() {
    const tabs = new Set();
    MODULES.forEach((m) => {
      if (m.handler === "legacy") tabs.add(m.legacyTab || m.examTab);
    });
    return tabs;
  }

  function getWorkspaceTabs() {
    return MODULES.filter((m) => m.handler === "workspace" || m.handler === "factory").map((m) => m.examTab);
  }

  function getBackendModules() {
    return MODULES.filter((m) => !isMenuVisible(m));
  }

  global.IMIS_EXAM_ENGINE_REGISTRY = {
    version: "rev410-emergency-restore",
    EMERGENCY_MARKS_MODE,
    EMERGENCY_VISIBLE_TABS,
    VISIBLE_SIDEBAR_TABS,
    total: MODULES.length,
    visibleMenuCount: MODULES.filter(isMenuVisible).length,
    groupOrder: GROUP_ORDER,
    focusOrder: FOCUS_ORDER,
    modules: MODULES,
    byExamTab,
    byId,
    getSidebarSubmodules,
    getRightsMatrixSubmodules,
    getBackendModules,
    resolveFocusKey,
    isMenuVisible,
    isModuleRoleAllowed,
    getLegacyTabs,
    getWorkspaceTabs,
    BACKEND_ONLY_TABS
  };
})(typeof window !== "undefined" ? window : globalThis);
