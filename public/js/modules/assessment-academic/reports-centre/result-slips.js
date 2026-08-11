/** Result Slips — per-learner summative result slips */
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
      title: "Result Slips",
      description: "Per-learner result slips with PDF download links.",
      render: async (scope) => {
        const data = await global.IMIS_AA_SCOPED_VIEW.fetchScopedJson("/api/assessment-academic/reports/result-slips", scope);
        const rows = (data.slips || []).slice(0, 100).map((r) => [
          AA().escapeHtml(String(r.rank ?? "—")),
          AA().escapeHtml(r.full_name || "—"),
          AA().escapeHtml(r.admission_number || "—"),
          AA().escapeHtml(r.mean != null ? Number(r.mean).toFixed(1) : "—"),
          AA().escapeHtml(r.overall || "—"),
          `<a href="${AA().escapeHtml(r.pdf_url || "#")}" target="_blank" rel="noopener">PDF</a>`
        ]);
        return `
          <p class="small-note">${data.learner_count} result slips · ${data.elapsed_ms}ms · Click PDF to open learner exam script.</p>
          ${global.IMIS_AA_SCOPED_VIEW.renderTable(["Rank", "Learner", "Adm No.", "Mean", "Band", "Slip"], rows)}`;
      }
    });
  }

  global.IMIS_AA_REPORTS_CENTRE_RESULT_SLIPS = { mount, sectionId: "result-slips" };
})(typeof window !== "undefined" ? window : globalThis);
