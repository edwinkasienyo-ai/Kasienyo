/**
 * IMIS Academic Engine — Submodule registry with enterprise enforcement (rev297).
 */
(function (global) {
  const FOCUS_ORDER = [
    { key: "curriculum-editor", label: "Curriculum Editor" },
    { key: "teaching", label: "Teaching & Resources" },
    { key: "operations", label: "Academic Operations" },
    { key: "learner", label: "Learner Academic Management" },
    { key: "analytics", label: "Academic Analytics" },
    { key: "ai", label: "Academic AI" },
    { key: "governance", label: "Academic Governance" }
  ];

  const FOCUS_BY_TAB = {
    "academic-dashboard": "operations",
    "curriculum-management": "curriculum-editor",
    "learning-areas": "curriculum-editor",
    strands: "curriculum-editor",
    "sub-strands": "curriculum-editor",
    competencies: "curriculum-editor",
    values: "curriculum-editor",
    pcis: "curriculum-editor",
    "curriculum-coverage": "curriculum-editor",
    "schemes-of-work": "teaching",
    "lesson-plans": "teaching",
    "teaching-resources": "teaching",
    "academic-teacher-notes": "teaching",
    "academic-learner-notes": "teaching",
    "academic-reference-materials": "teaching",
    "academic-digital-library": "teaching",
    "class-management": "operations",
    "subject-allocation": "operations",
    "academic-timetabling": "operations",
    "academic-calendar-mgmt": "operations",
    "academic-analytics-center": "analytics",
    "academic-cbc-analytics": "analytics",
    "academic-competency-analytics": "analytics",
    "academic-performance-reports": "analytics",
    "academic-ai-assistant": "ai",
    "academic-ai-lesson-planner": "ai",
    "academic-ai-competency-insights": "ai",
    "academic-ai-risk-detector": "ai"
  };

  const GROUP_ORDER = [
    "Curriculum",
    "Teaching",
    "Academic Operations",
    "Learner Academic Management",
    "Academic Analytics",
    "Academic AI",
    "Academic Governance"
  ];

  const MODULES = [
    { id: "academic-dashboard", label: "Academic Dashboard", examTab: "academic-dashboard", group: "Academic Operations", handler: "workspace", archetype: "command-centre" },
    { id: "academic-curriculum-management", label: "Curriculum Management", examTab: "curriculum-management", group: "Curriculum", handler: "workspace", archetype: "curriculum-editor", linkedExamTab: "curriculum-mapping" },
    { id: "academic-learning-areas", label: "Learning Areas", examTab: "learning-areas", group: "Curriculum", handler: "workspace", archetype: "curriculum-editor" },
    { id: "academic-strands", label: "Strands", examTab: "strands", group: "Curriculum", handler: "workspace", archetype: "curriculum-editor" },
    { id: "academic-sub-strands", label: "Sub-Strands", examTab: "sub-strands", group: "Curriculum", handler: "workspace", archetype: "curriculum-editor" },
    { id: "academic-competencies", label: "Competencies", examTab: "competencies", group: "Curriculum", handler: "workspace", archetype: "curriculum-editor" },
    { id: "academic-values", label: "Values", examTab: "values", group: "Curriculum", handler: "workspace", archetype: "curriculum-editor" },
    { id: "academic-pcis", label: "PCIs", examTab: "pcis", group: "Curriculum", handler: "workspace", archetype: "curriculum-editor" },
    { id: "academic-curriculum-coverage", label: "Curriculum Coverage", examTab: "curriculum-coverage", group: "Curriculum", handler: "workspace", archetype: "cbc-analytics" },
    { id: "academic-schemes-of-work", label: "Schemes of Work", examTab: "schemes-of-work", group: "Teaching", handler: "workspace", archetype: "scheme-builder" },
    { id: "academic-lesson-plans", label: "Lesson Plans", examTab: "lesson-plans", group: "Teaching", handler: "workspace", archetype: "notes-editor" },
    { id: "academic-teaching-resources", label: "Teaching Resources", examTab: "teaching-resources", group: "Teaching", handler: "workspace", archetype: "resource-library" },
    { id: "academic-teacher-notes", label: "Teacher Notes", examTab: "academic-teacher-notes", group: "Teaching", handler: "workspace", archetype: "notes-editor" },
    { id: "academic-learner-notes", label: "Learner Notes", examTab: "academic-learner-notes", group: "Teaching", handler: "workspace", archetype: "notes-editor" },
    { id: "academic-reference-materials", label: "Reference Materials", examTab: "academic-reference-materials", group: "Teaching", handler: "workspace", archetype: "resource-library" },
    { id: "academic-digital-library", label: "Academic Digital Library", examTab: "academic-digital-library", group: "Teaching", handler: "workspace", archetype: "resource-library", linkedExamTab: "assessment-factory" },
    { id: "academic-class-management", label: "Class Management", examTab: "class-management", group: "Academic Operations", handler: "workspace", archetype: "operations-command" },
    { id: "academic-subject-allocation", label: "Subject Allocation", examTab: "subject-allocation", group: "Academic Operations", handler: "workspace", archetype: "planning-calendar" },
    { id: "academic-timetabling", label: "Class Timetabling", examTab: "academic-timetabling", group: "Academic Operations", handler: "workspace", archetype: "schedule-grid", linkedExamTab: "timetabling" },
    { id: "academic-calendar", label: "Academic Calendar", examTab: "academic-calendar-mgmt", group: "Academic Operations", handler: "workspace", archetype: "calendar-sync" },
    { id: "academic-learner-profiles", label: "Learner Academic Profiles", examTab: "academic-learner-profiles", group: "Learner Academic Management", handler: "workspace", archetype: "learner-profile" },
    { id: "academic-enrollment", label: "Academic Enrollment", examTab: "academic-enrollment", group: "Learner Academic Management", handler: "workspace", archetype: "registration-desk" },
    { id: "academic-attendance", label: "Academic Attendance", examTab: "academic-attendance", group: "Learner Academic Management", handler: "workspace", archetype: "attendance-roster" },
    { id: "academic-lesson-attendance", label: "Lesson Attendance", examTab: "academic-lesson-attendance", group: "Learner Academic Management", handler: "workspace", archetype: "attendance-roster" },
    { id: "academic-lesson-clock", label: "Lesson Clock In/Out", examTab: "academic-lesson-clock", group: "Learner Academic Management", handler: "workspace", archetype: "attendance-roster" },
    { id: "academic-progress-tracking", label: "Progress Tracking", examTab: "academic-progress-tracking", group: "Learner Academic Management", handler: "workspace", archetype: "competency-tracker" },
    { id: "academic-interventions", label: "Academic Interventions", examTab: "academic-interventions", group: "Learner Academic Management", handler: "workspace", archetype: "intervention-engine" },
    { id: "academic-analytics-center", label: "Academic Analytics Center", examTab: "academic-analytics-center", group: "Academic Analytics", handler: "workspace", archetype: "institutional-analytics" },
    { id: "academic-cbc-analytics", label: "Academic CBC Analytics", examTab: "academic-cbc-analytics", group: "Academic Analytics", handler: "workspace", archetype: "cbc-analytics" },
    { id: "academic-competency-analytics", label: "Academic Competency Analytics", examTab: "academic-competency-analytics", group: "Academic Analytics", handler: "workspace", archetype: "competency-analytics" },
    { id: "academic-performance-reports", label: "Academic Performance Reports", examTab: "academic-performance-reports", group: "Academic Analytics", handler: "workspace", archetype: "report-builder" },
    { id: "academic-ai-assistant", label: "Academic AI Assistant", examTab: "academic-ai-assistant", group: "Academic AI", handler: "workspace", archetype: "ai-assistant" },
    { id: "academic-ai-lesson-planner", label: "AI Lesson Planner", examTab: "academic-ai-lesson-planner", group: "Academic AI", handler: "workspace", archetype: "ai-paper-assist" },
    { id: "academic-ai-competency-insights", label: "AI Competency Insights", examTab: "academic-ai-competency-insights", group: "Academic AI", handler: "workspace", archetype: "ai-predictor" },
    { id: "academic-ai-risk-detector", label: "Academic AI Risk Detector", examTab: "academic-ai-risk-detector", group: "Academic AI", handler: "workspace", archetype: "ai-risk-detector" },
    { id: "academic-governance", label: "Academic Governance Center", examTab: "academic-governance", group: "Academic Governance", handler: "workspace", archetype: "governance-gates" },
    { id: "academic-approval-matrix", label: "Academic Approval Matrix", examTab: "academic-approval-matrix", group: "Academic Governance", handler: "workspace", archetype: "approval-matrix" },
    { id: "academic-audit-center", label: "Academic Audit Center", examTab: "academic-audit-center", group: "Academic Governance", handler: "workspace", archetype: "audit-trail" },
    { id: "academic-compliance", label: "Academic Compliance", examTab: "academic-compliance", group: "Academic Governance", handler: "workspace", archetype: "compliance-checklist" },
    { id: "academic-archive", label: "Academic Archive", examTab: "academic-archive", group: "Academic Governance", handler: "workspace", archetype: "archive-browser" },
    { id: "academic-recovery", label: "Academic Recovery", examTab: "academic-recovery", group: "Academic Governance", handler: "workspace", archetype: "recovery-console" }
  ];

  const byExamTab = new Map(MODULES.map((m) => [m.examTab, m]));
  const byId = new Map(MODULES.map((m) => [m.id, m]));

  function resolveFocusKey(mod) {
    if (mod.focusKey) return mod.focusKey;
    if (FOCUS_BY_TAB[mod.examTab]) return FOCUS_BY_TAB[mod.examTab];
    const g = mod.group || "Academic Operations";
    const groupFocus = {
      Curriculum: "curriculum-editor",
      Teaching: "teaching",
      "Academic Operations": "operations",
      "Learner Academic Management": "learner",
      "Academic Analytics": "analytics",
      "Academic AI": "ai",
      "Academic Governance": "governance"
    };
    return groupFocus[g] || "operations";
  }

  function getRightsMatrixSubmodules() {
    const out = [];
    FOCUS_ORDER.forEach((focus) => {
      const items = MODULES.filter((m) => resolveFocusKey(m) === focus.key);
      if (!items.length) return;
      out.push({
        id: `academic-focus-${focus.key}`,
        groupLabel: focus.label,
        rightsSubgroup: true
      });
      items.forEach((m) => {
        out.push({
          id: m.id,
          label: m.label,
          targetModule: "system-academic-engine",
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
      const items = MODULES.filter((m) => resolveFocusKey(m) === focus.key);
      if (!items.length) return;
      if (focus.key !== lastFocus) {
        out.push({ id: `academic-focus-${focus.key}`, groupLabel: focus.label });
        lastFocus = focus.key;
      }
      items.forEach((m) => {
        out.push({
          id: m.id,
          label: m.label,
          targetModule: "system-academic-engine",
          options: { examTab: m.examTab, focusKey: resolveFocusKey(m) },
          roles: m.roles || undefined
        });
      });
    });
    return out;
  }

  global.IMIS_ACADEMIC_ENGINE_REGISTRY = {
    version: "rev297",
    engine: "academic",
    GROUP_ORDER,
    FOCUS_ORDER,
    modules: MODULES,
    byExamTab,
    byId,
    getSidebarSubmodules,
    getRightsMatrixSubmodules,
    resolveFocusKey,
    count: MODULES.length
  };
})(typeof window !== "undefined" ? window : globalThis);
