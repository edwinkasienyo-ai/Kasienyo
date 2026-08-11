/**
 * IMIS Assessment & Academic — upcoming-assessments router
 */
(function (global) {
  "use strict";

  function rev() {
    return global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "601-aa-full-sync";
  }

  function sectionDefs() {
    const v = rev();
    const q = (path) => `${path}?v=${v}`;
    return [
      {
        id: "performance-summary",
        label: "Performance Summary",
        script: q("/js/modules/assessment-academic/upcoming-assessments/performance-summary.js"),
        globalKey: "IMIS_AA_UPCOMING_ASSESSMENTS_PERFORMANCE_SUMMARY"
      },
      {
        id: "exam-batch-generation",
        label: "Assessment Batch Generation",
        script: q("/js/modules/assessment-academic/upcoming-assessments/exam-batch-generation.js"),
        globalKey: "IMIS_AA_UPCOMING_ASSESSMENTS_EXAM_BATCH_GENERATION"
      },
      {
        id: "examination-planning",
        label: "Examination Planning",
        script: q("/js/modules/assessment-academic/upcoming-assessments/examination-planning.js"),
        globalKey: "IMIS_AA_UPCOMING_ASSESSMENTS_EXAMINATION_PLANNING"
      },
      {
        id: "exam-generation",
        label: "Exam Generation",
        script: q("/js/modules/assessment-academic/upcoming-assessments/exam-generation.js"),
        globalKey: "IMIS_AA_UPCOMING_ASSESSMENTS_EXAM_GENERATION"
      }
    ];
  }

  function mount(container, options = {}) {
    const HOST = global.IMIS_AA_SUBTAB_HOST;
    if (!HOST?.mountWithSubtabs) {
      container.innerHTML = '<p class="small-note">Sub-tab host not loaded.</p>';
      return;
    }
    return HOST.mountWithSubtabs(container, sectionDefs(), { ...options, primaryTab: "upcoming-assessments" });
  }
  global.IMIS_AA_UPCOMING_ASSESSMENTS = { mount, moduleId: "upcoming-assessments", sectionDefs };
})(typeof window !== "undefined" ? window : globalThis);
