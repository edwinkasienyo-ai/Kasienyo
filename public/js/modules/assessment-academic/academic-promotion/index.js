/**
 * IMIS Assessment & Academic — academic-promotion router
 */
(function (global) {
  "use strict";
  const REV = () => global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "603-aa-audit-complete";
  const rev = (path) => `${path}?v=${REV()}`;
  const BUNDLE = rev("/js/modules/assessment-academic/academic-promotion/promotion-processing.js");
  const SECTIONS = [
    { id: "promotion-processing", label: "Promotion Processing", script: BUNDLE, globalKey: "IMIS_AA_ACADEMIC_PROMOTION_PROMOTION_PROCESSING" },
    { id: "transition-processing", label: "Transition Processing", script: BUNDLE, globalKey: "IMIS_AA_ACADEMIC_PROMOTION_TRANSITION_PROCESSING" },
    { id: "graduation", label: "Graduation", script: BUNDLE, globalKey: "IMIS_AA_ACADEMIC_PROMOTION_GRADUATION" },
    { id: "academic-history", label: "Academic History", script: BUNDLE, globalKey: "IMIS_AA_ACADEMIC_PROMOTION_ACADEMIC_HISTORY" },
    { id: "alumni-records", label: "Alumni Records", script: BUNDLE, globalKey: "IMIS_AA_ACADEMIC_PROMOTION_ALUMNI_RECORDS" }
  ];
  function mount(container, options = {}) {
    const HOST = global.IMIS_AA_SUBTAB_HOST;
    if (!HOST?.mountWithSubtabs) {
      container.innerHTML = '<p class="small-note">Sub-tab host not loaded.</p>';
      return;
    }
    return HOST.mountWithSubtabs(container, SECTIONS, { ...options, primaryTab: "academic-promotion" });
  }
  global.IMIS_AA_ACADEMIC_PROMOTION = { mount, moduleId: "academic-promotion" };
})(typeof window !== "undefined" ? window : globalThis);
