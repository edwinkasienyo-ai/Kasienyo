/** Learner Performance Analytics — scoped ranking with summary KPIs */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;

  async function mount(container, options = {}) {
    await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-scoped-view.js"));
    return VIEW().mountScopedScreen(container, options, {
      title: "Learner Performance Analytics",
      description: "Top learners by mean score for the selected batch, grade, and stream.",
      loadContent: async (scope, el) => {
        const [data, summary] = await Promise.all([
          VIEW().fetchScopedJson("/api/assessment-academic/result-processing/ranking", scope),
          VIEW().fetchScopedJson("/api/assessment-academic/performance-summary", scope)
        ]);
        const rows = (data.learners || []).slice(0, 100).map((r) => [
          AA().escapeHtml(String(r.rank ?? "—")),
          AA().escapeHtml(r.full_name || "—"),
          AA().escapeHtml(r.stream || "—"),
          AA().escapeHtml(r.mean != null ? Number(r.mean).toFixed(1) : "—"),
          AA().escapeHtml(r.overall || "—")
        ]);
        el.innerHTML = `
          <div class="aa-summary-grid">
            <div class="aa-summary-card"><span class="aa-summary-label">Registered</span><strong>${summary.registered_learners ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">With marks</span><strong>${summary.learners_with_marks ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Completion</span><strong>${summary.marks_completion_pct ?? "—"}%</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Grade mean</span><strong>${summary.mean_mark ?? "—"}</strong></div>
          </div>
          <p class="small-note">${data.learner_count} learners ranked · ${data.elapsed_ms}ms</p>
          ${VIEW().renderTable(["Rank", "Learner", "Stream", "Mean", "Band"], rows)}`;
      }
    });
  }

  global.IMIS_AA_ACADEMIC_ANALYTICS_LEARNER_PERFORMANCE = { mount, sectionId: "learner-performance" };
})(typeof window !== "undefined" ? window : globalThis);
