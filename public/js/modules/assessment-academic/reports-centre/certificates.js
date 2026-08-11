/** Certificates — excellence and top performer awards */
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
      title: "Certificates",
      description: "Top performers and excellence award candidates for certificate printing.",
      render: async (scope) => {
        const data = await global.IMIS_AA_SCOPED_VIEW.fetchScopedJson("/api/assessment-academic/reports/certificates", scope);
        const topRows = (data.top_performers || []).map((r) => [
          AA().escapeHtml(String(r.rank ?? "—")),
          AA().escapeHtml(r.full_name || "—"),
          AA().escapeHtml(r.stream || "—"),
          AA().escapeHtml(r.mean != null ? Number(r.mean).toFixed(1) : "—"),
          AA().escapeHtml(r.overall || "—")
        ]);
        const excRows = (data.excellence_awards || []).slice(0, 20).map((r) => [
          AA().escapeHtml(r.full_name || "—"),
          AA().escapeHtml(r.mean != null ? Number(r.mean).toFixed(1) : "—"),
          AA().escapeHtml(r.overall || "—")
        ]);
        return `
          <h4>Top 10 performers</h4>
          ${global.IMIS_AA_SCOPED_VIEW.renderTable(["Rank", "Learner", "Stream", "Mean", "Band"], topRows)}
          <h4 style="margin-top:14px">Excellence awards (EE / ≥75%)</h4>
          ${global.IMIS_AA_SCOPED_VIEW.renderTable(["Learner", "Mean", "Band"], excRows)}
          <p class="small-note">${data.elapsed_ms}ms · Certificate PDF templates via document engine pending.</p>`;
      }
    });
  }

  global.IMIS_AA_REPORTS_CENTRE_CERTIFICATES = { mount, sectionId: "certificates" };
})(typeof window !== "undefined" ? window : globalThis);
