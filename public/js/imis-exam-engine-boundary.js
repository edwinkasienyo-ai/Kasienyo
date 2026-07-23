/**
 * Examination vs Academic Engine boundary — no duplicate submodules (rev244).
 */
(function (global) {
  /** examTab keys owned exclusively by Academic Engine (removed from Examination registry). */
  const ACADEMIC_ONLY_TABS = new Set([
    "academic-dashboard", "curriculum-management", "learning-areas", "strands", "sub-strands",
    "competencies", "values", "pcis", "curriculum-coverage", "schemes-of-work", "lesson-plans",
    "teaching-resources", "academic-teacher-notes", "academic-learner-notes", "academic-reference-materials",
    "academic-digital-library", "class-management", "subject-allocation", "academic-timetabling",
    "academic-calendar-mgmt", "academic-learner-profiles", "academic-enrollment", "academic-attendance",
    "academic-lesson-attendance", "academic-lesson-clock",
    "academic-progress-tracking", "academic-interventions", "academic-analytics-center",
    "academic-cbc-analytics", "academic-competency-analytics", "academic-performance-reports",
    "academic-ai-assistant", "academic-ai-lesson-planner", "academic-ai-competency-insights",
    "academic-ai-risk-detector", "academic-governance", "academic-approval-matrix",
    "academic-audit-center", "academic-compliance", "academic-archive", "academic-recovery"
  ]);

  /** Former exam tabs relocated to academic-only (deduped). */
  const RELOCATED_TO_ACADEMIC = {
    "teacher-notes": "academic-teacher-notes",
    "learner-notes": "academic-learner-notes",
    "reference-materials": "academic-reference-materials",
    "digital-library": "academic-digital-library",
    "academic-calendar": "academic-calendar-mgmt",
    "learner-profile": "academic-learner-profiles",
    "audit-command-center": "academic-audit-center"
  };

  /** Cross-engine correlation — examination tab → academic peer. */
  const EXAM_TO_ACADEMIC = {
    "curriculum-mapping": "curriculum-management",
    "assessment-factory": "academic-digital-library",
    "exam-planning": "academic-calendar-mgmt",
    "exam-registration": "academic-enrollment",
    "timetabling": "academic-timetabling",
    "gradebook": "academic-learner-profiles",
    "competency-tracking": "academic-progress-tracking",
    "analytics": "academic-analytics-center",
    "cbc-analytics": "academic-cbc-analytics",
    "competency-analytics": "academic-competency-analytics",
    "audit-center": "academic-audit-center",
    "intervention-management": "academic-interventions",
    "ai-assistant": "academic-ai-assistant"
  };

  const ACADEMIC_TO_EXAM = Object.fromEntries(
    Object.entries(EXAM_TO_ACADEMIC).map(([k, v]) => [v, k])
  );

  function isAcademicOnly(examTab) {
    return ACADEMIC_ONLY_TABS.has(examTab) || Boolean(RELOCATED_TO_ACADEMIC[examTab]);
  }

  function resolveRelocatedTab(examTab) {
    return RELOCATED_TO_ACADEMIC[examTab] || examTab;
  }

  function peerInOtherEngine(examTab, fromEngine = "exam") {
    if (fromEngine === "exam") return EXAM_TO_ACADEMIC[examTab] || null;
    return ACADEMIC_TO_EXAM[examTab] || null;
  }

  function openPeerModule(examTab, fromEngine = "exam") {
    const peer = peerInOtherEngine(examTab, fromEngine);
    if (!peer || typeof global.openModule !== "function") return;
    const parent = fromEngine === "exam" ? "system-academic-engine" : "system-cbc-editor";
    void global.openModule(parent, { examTab: peer });
  }

  global.IMIS_ENGINE_BOUNDARY = {
    version: "rev244",
    ACADEMIC_ONLY_TABS,
    RELOCATED_TO_ACADEMIC,
    EXAM_TO_ACADEMIC,
    isAcademicOnly,
    resolveRelocatedTab,
    peerInOtherEngine,
    openPeerModule
  };
})(typeof window !== "undefined" ? window : globalThis);
