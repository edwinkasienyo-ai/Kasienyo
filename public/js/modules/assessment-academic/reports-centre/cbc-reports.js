/** CBC Reports — band distribution and LA performance */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const SHELL = () => global.IMIS_AA_RESULT_REPORT_SHELL;

  async function mount(container, options = {}) {
    const v = AA().moduleRev?.() || "604-aa-complete";
    if (!SHELL()?.mountResultScreen) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-result-report-shell.js?v=${v}`);
    }
    return SHELL().mountResultScreen(container, options, {
      title: "CBC Reports",
      description: "CBC band distribution and learning-area means for the selected batch.",
      render: async (scope) => {
        const data = await global.IMIS_AA_SCOPED_VIEW.fetchScopedJson("/api/assessment-academic/reports/cbc-summary", scope);
        const bandRows = (data.band_distribution || []).map((b) => [
          AA().escapeHtml(b.band || "—"),
          AA().escapeHtml(String(b.count ?? "—"))
        ]);
        const laRows = (data.learning_areas || []).slice(0, 20).map((la) => [
          AA().escapeHtml(la.learning_area || "—"),
          AA().escapeHtml(la.mean != null ? Number(la.mean).toFixed(1) : "—"),
          AA().escapeHtml(la.ee_code || "—")
        ]);
        return `
          <div class="aa-summary-grid">
            <div class="aa-summary-card"><span class="aa-summary-label">Grade mean</span><strong>${data.grade_mean ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Completion</span><strong>${data.completion_pct ?? "—"}%</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Learners</span><strong>${data.learner_count ?? "—"}</strong></div>
          </div>
          <h4 style="margin-top:14px">Band distribution</h4>
          ${global.IMIS_AA_SCOPED_VIEW.renderTable(["Band", "Learners"], bandRows)}
          <h4 style="margin-top:14px">Learning areas</h4>
          ${global.IMIS_AA_SCOPED_VIEW.renderTable(["Learning area", "Mean", "EE code"], laRows)}
          <p class="small-note">${data.elapsed_ms}ms</p>`;
      }
    });
  }

  global.IMIS_AA_REPORTS_CENTRE_CBC_REPORTS = { mount, sectionId: "cbc-reports" };
})(typeof window !== "undefined" ? window : globalThis);
