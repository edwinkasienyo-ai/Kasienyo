/** Stream Analysis — stream comparison + View/Print/Download */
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
      title: "Stream Analysis",
      description: "Mean score comparison by stream. Wanyama uses single cohort stream All.",
      render: async (scope) => {
        const data = await VIEW().fetchScopedJson("/api/assessment-academic/result-processing/stream-analysis", scope);
        const streams = Object.entries(data.stream_means || {});
        const note = streams.length <= 1
          ? `<p class="small-note aa-stream-note">Single cohort (${AA().escapeHtml(streams[0]?.[0] || "All")}) — stream mean ${streams[0]?.[1] ?? "—"}%</p>`
          : "";
        const rows = streams.map(([st, mean]) => [
          AA().escapeHtml(st),
          AA().escapeHtml(mean != null ? Number(mean).toFixed(1) : "—")
        ]);
        return `
          ${note}
          <p class="small-note">${data.learner_count} learners · ${data.elapsed_ms}ms</p>
          ${VIEW().renderTable(["Stream", "Mean %"], rows)}`;
      }
    });
  }

  global.IMIS_AA_RESULT_PROCESSING_STREAM_ANALYSIS = { mount, sectionId: "stream-analysis" };
})(typeof window !== "undefined" ? window : globalThis);
