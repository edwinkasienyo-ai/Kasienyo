/** Trend Analysis — server-side batch comparison */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;

  async function mount(container, options = {}) {
    await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-scoped-view.js"));
    return VIEW().mountScopedScreen(container, options, {
      title: "Trend Analysis",
      description: "Compare mean marks across canonical batches for the selected grade.",
      loadContent: async (scope, el) => {
        const data = await VIEW().fetchScopedJson("/api/assessment-academic/analytics/trend", scope);
        const rows = (data.points || []).map((p) => [
          AA().escapeHtml(p.batch_number || String(p.batch_id)),
          AA().escapeHtml(p.academic_year || "—"),
          AA().escapeHtml(p.term || "—"),
          AA().escapeHtml(p.exam_session || "—"),
          AA().escapeHtml(p.mean_mark != null ? String(p.mean_mark) : "—"),
          AA().escapeHtml(p.completion_pct != null ? `${p.completion_pct}%` : "—"),
          AA().escapeHtml(String(p.learners_with_marks ?? "—"))
        ]);
        el.innerHTML = `
          <div class="aa-summary-grid">
            <div class="aa-summary-card"><span class="aa-summary-label">Batches</span><strong>${data.batch_count ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Compared</span><strong>${data.compared ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Grade</span><strong>${AA().escapeHtml(data.grade || scope.grade)}</strong></div>
          </div>
          <p class="small-note">${data.elapsed_ms}ms</p>
          ${rows.length ? VIEW().renderTable(["Batch", "Year", "Term", "Session", "Mean", "Completion", "With marks"], rows) : `<p class="small-note">No comparable batch summaries for this grade yet.</p>`}`;
      }
    });
  }

  global.IMIS_AA_ACADEMIC_ANALYTICS_TREND = { mount, sectionId: "trend" };
})(typeof window !== "undefined" ? window : globalThis);
