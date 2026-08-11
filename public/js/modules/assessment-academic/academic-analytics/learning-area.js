/** Learning Area Analytics — CBC level grouping with EE bands */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;

  async function mount(container, options = {}) {
    await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-scoped-view.js"));
    return VIEW().mountScopedScreen(container, options, {
      title: "Learning Area Analytics",
      description: "Mean scores and EE band codes per learning area, grouped by CBC level.",
      loadContent: async (scope, el) => {
        const data = await VIEW().fetchScopedJson("/api/assessment-academic/analytics/learning-area", scope);
        const blocks = (data.by_level || []).map((block) => {
          const rows = (block.learning_areas || []).map((la) => [
            AA().escapeHtml(la.learning_area || "—"),
            AA().escapeHtml(la.mean != null ? Number(la.mean).toFixed(1) : "—"),
            AA().escapeHtml(la.ee_code || "—"),
            AA().escapeHtml(String(la.entries ?? "—"))
          ]);
          return `<h4 style="margin-top:14px">${AA().escapeHtml(block.level_label || block.level_key)}</h4>
            ${VIEW().renderTable(["Learning area", "Mean", "EE code", "Entries"], rows)}`;
        }).join("");
        el.innerHTML = `
          <div class="aa-summary-grid">
            <div class="aa-summary-card"><span class="aa-summary-label">Grade mean</span><strong>${data.grade_mean ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Completion</span><strong>${data.completion_pct ?? "—"}%</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Learning areas</span><strong>${(data.learning_areas || []).length}</strong></div>
          </div>
          <p class="small-note">${data.elapsed_ms}ms</p>
          ${blocks || VIEW().renderTable(["Learning area", "Mean", "EE code", "Entries"], (data.learning_areas || []).map((la) => [
            AA().escapeHtml(la.learning_area),
            AA().escapeHtml(la.mean != null ? Number(la.mean).toFixed(1) : "—"),
            AA().escapeHtml(la.ee_code || "—"),
            AA().escapeHtml(String(la.entries ?? "—"))
          ]))}`;
      }
    });
  }

  global.IMIS_AA_ACADEMIC_ANALYTICS_LEARNING_AREA = { mount, sectionId: "learning-area" };
})(typeof window !== "undefined" ? window : globalThis);
