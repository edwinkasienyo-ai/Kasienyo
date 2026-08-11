/** Automatic Grading — live engine + View/Print/Download */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;
  const SHELL = () => global.IMIS_AA_RESULT_REPORT_SHELL;

  async function mount(container, options = {}) {
    const v = AA().moduleRev?.() || "601-aa-full-sync";
    if (!SHELL()?.mountResultScreen) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-result-report-shell.js?v=${v}`);
    }
    return SHELL().mountResultScreen(container, options, {
      title: "Automatic Grading",
      description: "Curriculum-aware grading engine — ranked learners, LA means, stream means.",
      render: async (scope) => {
        const data = await VIEW().fetchScopedJson(
          "/api/assessment-academic/result-processing/automatic-grading",
          scope
        );
        const host = document.createElement("div");
        global.IMIS_AA_MERIT_PRESENTER.renderGradingPanel(host, data);
        return host.innerHTML;
      }
    });
  }

  global.IMIS_AA_RESULT_PROCESSING_AUTOMATIC_GRADING = { mount, sectionId: "automatic-grading" };
})(typeof window !== "undefined" ? window : globalThis);
