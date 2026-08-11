/**
 * IMIS Assessment & Academic — result-processing router
 */
(function (global) {
  "use strict";
  const REV = () => global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "603-aa-audit-complete";
  const rev = (path) => `${path}?v=${REV()}`;
  const SECTIONS = [
    {
      id: "moderation",
      label: "Moderation & Merit Hub",
      script: rev("/js/modules/assessment-academic/result-processing/moderation.js"),
      globalKey: "IMIS_AA_RESULT_PROCESSING_MODERATION"
    },
    {
      id: "provisional-merit-list",
      label: "Provisional Merit List",
      script: rev("/js/modules/assessment-academic/result-processing/provisional-merit-list.js"),
      globalKey: "IMIS_AA_RESULT_PROCESSING_PROVISIONAL_MERIT"
    },
    {
      id: "final-merit-list",
      label: "Final Merit List",
      script: rev("/js/modules/assessment-academic/result-processing/final-merit-list.js"),
      globalKey: "IMIS_AA_RESULT_PROCESSING_FINAL_MERIT"
    },
    {
      id: "verification",
      label: "Exam Verification",
      script: rev("/js/modules/assessment-academic/result-processing/verification.js"),
      globalKey: "IMIS_AA_RESULT_PROCESSING_VERIFICATION"
    },
    {
      id: "automatic-grading",
      label: "Automatic Grading",
      script: rev("/js/modules/assessment-academic/result-processing/automatic-grading.js"),
      globalKey: "IMIS_AA_RESULT_PROCESSING_AUTOMATIC_GRADING"
    },
    {
      id: "ranking",
      label: "Ranking",
      script: rev("/js/modules/assessment-academic/result-processing/ranking.js"),
      globalKey: "IMIS_AA_RESULT_PROCESSING_RANKING"
    },
    {
      id: "subject-analysis",
      label: "Subject Analysis",
      script: rev("/js/modules/assessment-academic/result-processing/subject-analysis.js"),
      globalKey: "IMIS_AA_RESULT_PROCESSING_SUBJECT_ANALYSIS"
    },
    {
      id: "stream-analysis",
      label: "Stream Analysis",
      script: rev("/js/modules/assessment-academic/result-processing/stream-analysis.js"),
      globalKey: "IMIS_AA_RESULT_PROCESSING_STREAM_ANALYSIS"
    },
    {
      id: "approval-centre",
      label: "Batch Status",
      script: rev("/js/modules/assessment-academic/result-processing/approval-centre.js"),
      globalKey: "IMIS_AA_RESULT_PROCESSING_APPROVAL_CENTRE"
    }
  ];
  function mount(container, options = {}) {
    const HOST = global.IMIS_AA_SUBTAB_HOST;
    if (!HOST?.mountWithSubtabs) {
      container.innerHTML = '<p class="small-note">Sub-tab host not loaded.</p>';
      return;
    }
    return HOST.mountWithSubtabs(container, SECTIONS, { ...options, primaryTab: "result-processing" });
  }
  global.IMIS_AA_RESULT_PROCESSING = { mount, moduleId: "result-processing" };
})(typeof window !== "undefined" ? window : globalThis);
