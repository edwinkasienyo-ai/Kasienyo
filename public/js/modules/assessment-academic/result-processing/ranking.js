/** Ranking — tie-sharing ranks + View/Print/Download */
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
      title: "Ranking",
      description: "Competition ranking with tie-sharing — same rank for equal totals.",
      render: async (scope) => {
        const data = await VIEW().fetchScopedJson("/api/assessment-academic/result-processing/ranking", scope);
        const rows = (data.learners || []).slice(0, 100).map((r) => [
          AA().escapeHtml(String(r.rank ?? "—")),
          AA().escapeHtml(r.full_name || "—"),
          AA().escapeHtml(r.stream || "—"),
          AA().escapeHtml(r.mean != null ? Number(r.mean).toFixed(1) : "—"),
          AA().escapeHtml(r.overall || r.points ?? "—")
        ]);
        return `
          <p class="small-note">${data.learner_count} ranked · ${data.elapsed_ms}ms · registered ${data.registered_learners ?? "—"}</p>
          ${VIEW().renderTable(["Rank", "Learner", "Stream", "Mean %", "Band/Pts"], rows)}`;
      }
    });
  }

  global.IMIS_AA_RESULT_PROCESSING_RANKING = { mount, sectionId: "ranking" };
})(typeof window !== "undefined" ? window : globalThis);
