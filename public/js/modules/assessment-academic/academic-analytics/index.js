/**
 * IMIS Assessment & Academic — academic-analytics router
 */
(function (global) {
  "use strict";
  const REV = () => global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "603-aa-audit-complete";
  const rev = (path) => `${path}?v=${REV()}`;
  const SECTIONS = [
    {
      id: "learner-performance",
      label: "Learner Performance Analytics",
      script: rev("/js/modules/assessment-academic/academic-analytics/learner-performance.js"),
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_LEARNER_PERFORMANCE"
    },
    {
      id: "teacher-performance",
      label: "Teacher Performance Analytics",
      script: rev("/js/modules/assessment-academic/academic-analytics/teacher-performance.js"),
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_TEACHER_PERFORMANCE"
    },
    {
      id: "learning-area",
      label: "Learning Area Analytics",
      script: rev("/js/modules/assessment-academic/academic-analytics/learning-area.js"),
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_LEARNING_AREA"
    },
    {
      id: "competency",
      label: "Competency Analytics",
      script: rev("/js/modules/assessment-academic/academic-analytics/competency.js"),
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_COMPETENCY"
    },
    {
      id: "trend",
      label: "Trend Analysis",
      script: rev("/js/modules/assessment-academic/academic-analytics/trend.js"),
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_TREND"
    },
    {
      id: "ai-insights",
      label: "Assessment Intelligence",
      script: rev("/js/modules/assessment-academic/academic-analytics/ai-insights.js"),
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_AI_INSIGHTS"
    }
  ];
  function mount(container, options = {}) {
    const HOST = global.IMIS_AA_SUBTAB_HOST;
    if (!HOST?.mountWithSubtabs) {
      container.innerHTML = '<p class="small-note">Sub-tab host not loaded.</p>';
      return;
    }
    return HOST.mountWithSubtabs(container, SECTIONS, { ...options, primaryTab: "academic-analytics" });
  }
  global.IMIS_AA_ACADEMIC_ANALYTICS = { mount, moduleId: "academic-analytics" };
})(typeof window !== "undefined" ? window : globalThis);
