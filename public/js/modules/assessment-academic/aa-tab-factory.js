/**
 * IMIS Assessment & Academic — factory for scoped analytics/report/promotion tabs
 */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;

  function registerScopedTab(globalKey, sectionId, title, description, loadContent) {
    async function mount(container, options = {}) {
      await AA().loadScript("/js/modules/assessment-academic/aa-scoped-view.js?v=aa-v12");
      return VIEW().mountScopedScreen(container, options, { title, description, loadContent });
    }
    global[globalKey] = { mount, sectionId };
  }

  global.IMIS_AA_TAB_FACTORY = { registerScopedTab, VIEW, AA };
})(typeof window !== "undefined" ? window : globalThis);
