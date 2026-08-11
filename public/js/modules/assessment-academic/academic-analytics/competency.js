/** Competency Analytics — overall band distribution */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;

  async function mount(container, options = {}) {
    await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-scoped-view.js"));
    return VIEW().mountScopedScreen(container, options, {
      title: "Competency Analytics",
      description: "Distribution of overall performance bands (CBC / 844).",
      loadContent: async (scope, el) => {
        const data = await VIEW().fetchScopedJson("/api/assessment-academic/analytics/competency", scope);
        const rows = (data.bands || []).map((b) => [
          AA().escapeHtml(b.band || "—"),
          AA().escapeHtml(String(b.count ?? "—")),
          AA().escapeHtml(b.share_pct != null ? `${b.share_pct}%` : "—")
        ]);
        el.innerHTML = `
          <div class="aa-summary-grid">
            <div class="aa-summary-card"><span class="aa-summary-label">Learners</span><strong>${data.learner_count ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Completion</span><strong>${data.completion_pct ?? "—"}%</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Curriculum</span><strong>${AA().escapeHtml(data.curriculum || "CBC")}</strong></div>
          </div>
          ${VIEW().renderTable(["Overall band", "Learners", "Share"], rows)}
          <p class="small-note">${data.elapsed_ms}ms</p>`;
      }
    });
  }

  global.IMIS_AA_ACADEMIC_ANALYTICS_COMPETENCY = { mount, sectionId: "competency" };
})(typeof window !== "undefined" ? window : globalThis);
