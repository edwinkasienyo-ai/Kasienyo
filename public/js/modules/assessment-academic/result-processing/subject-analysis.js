/** Subject Analysis — LA analytics + View/Print/Download */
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
      title: "Subject Analysis",
      description: "Learning area means for the selected batch, grade, and stream.",
      render: async (scope) => {
        const data = await VIEW().fetchScopedJson("/api/assessment-academic/result-processing/subject-analysis", scope);
        const rows = Object.entries(data.learning_area_means || {})
          .sort((a, b) => Number(b[1]?.mean || 0) - Number(a[1]?.mean || 0))
          .map(([la, stat]) => [
            AA().escapeHtml(la),
            AA().escapeHtml(stat.mean != null ? Number(stat.mean).toFixed(1) : "—"),
            AA().escapeHtml(String(stat.count ?? "—"))
          ]);
        return `
          <p class="small-note">Grade mean: <strong>${data.grade_mean ?? "—"}%</strong> · ${data.learner_count} learners · ${data.elapsed_ms}ms</p>
          ${VIEW().renderTable(["Learning area", "Mean %", "Entries"], rows)}`;
      }
    });
  }

  global.IMIS_AA_RESULT_PROCESSING_SUBJECT_ANALYSIS = { mount, sectionId: "subject-analysis" };
})(typeof window !== "undefined" ? window : globalThis);
