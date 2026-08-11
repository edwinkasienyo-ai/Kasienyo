/**
 * IMIS Assessment & Academic — reports-centre router
 */
(function (global) {
  "use strict";
  const REV = () => global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "603-aa-audit-complete";
  const rev = (path) => `${path}?v=${REV()}`;
  const SECTIONS = [
    {
      id: "learner-report-cards",
      label: "Learners Assessment Report",
      script: rev("/js/modules/assessment-academic/reports-centre/learner-report-cards.js"),
      globalKey: "IMIS_AA_REPORTS_CENTRE_LEARNER_REPORT_CARDS"
    },
    {
      id: "progress-reports",
      label: "Progress Reports",
      script: rev("/js/modules/assessment-academic/reports-centre/progress-reports.js"),
      globalKey: "IMIS_AA_REPORTS_CENTRE_PROGRESS_REPORTS"
    },
    {
      id: "cbc-reports",
      label: "CBC Reports",
      script: rev("/js/modules/assessment-academic/reports-centre/cbc-reports.js"),
      globalKey: "IMIS_AA_REPORTS_CENTRE_CBC_REPORTS"
    },
    {
      id: "transcript-generator",
      label: "Transcript Generator",
      script: rev("/js/modules/assessment-academic/reports-centre/transcript-generator.js"),
      globalKey: "IMIS_AA_REPORTS_CENTRE_TRANSCRIPT_GENERATOR"
    },
    {
      id: "certificates",
      label: "Certificates",
      script: rev("/js/modules/assessment-academic/reports-centre/certificates.js"),
      globalKey: "IMIS_AA_REPORTS_CENTRE_CERTIFICATES"
    },
    {
      id: "result-slips",
      label: "Result Slips",
      script: rev("/js/modules/assessment-academic/reports-centre/result-slips.js"),
      globalKey: "IMIS_AA_REPORTS_CENTRE_RESULT_SLIPS"
    }
  ];
  function mount(container, options = {}) {
    const HOST = global.IMIS_AA_SUBTAB_HOST;
    if (!HOST?.mountWithSubtabs) {
      container.innerHTML = '<p class="small-note">Sub-tab host not loaded.</p>';
      return;
    }
    return HOST.mountWithSubtabs(container, SECTIONS, { ...options, primaryTab: "reports-centre" });
  }
  global.IMIS_AA_REPORTS_CENTRE = { mount, moduleId: "reports-centre" };
})(typeof window !== "undefined" ? window : globalThis);
