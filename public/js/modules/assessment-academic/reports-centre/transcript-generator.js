/** Transcript Generator — ranked learners with subject scores */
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
      title: "Transcript Generator",
      description: "Official transcript data — rank, mean and subject scores for export.",
      render: async (scope) => {
        const data = await global.IMIS_AA_SCOPED_VIEW.fetchScopedJson("/api/assessment-academic/reports/transcript", scope);
        const rows = (data.learners || []).slice(0, 100).map((r) => [
          AA().escapeHtml(String(r.rank ?? "—")),
          AA().escapeHtml(r.full_name || "—"),
          AA().escapeHtml(r.admission_number || "—"),
          AA().escapeHtml(r.stream || "—"),
          AA().escapeHtml(r.mean != null ? Number(r.mean).toFixed(1) : "—"),
          AA().escapeHtml(r.overall || "—")
        ]);
        return `
          <p class="small-note">${data.learner_count} learners · ${data.elapsed_ms}ms · Download PDF uses institution merit document until per-learner transcript PDF ships.</p>
          ${global.IMIS_AA_SCOPED_VIEW.renderTable(["Rank", "Learner", "Adm No.", "Stream", "Mean", "Band"], rows)}`;
      }
    });
  }

  global.IMIS_AA_REPORTS_CENTRE_TRANSCRIPT_GENERATOR = { mount, sectionId: "transcript-generator" };
})(typeof window !== "undefined" ? window : globalThis);
