/** Teacher Performance Analytics — teacher–LA attribution from register */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;

  async function mount(container, options = {}) {
    await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-scoped-view.js"));
    return VIEW().mountScopedScreen(container, options, {
      title: "Teacher Performance Analytics",
      description: "Learning-area means attributed to registered teachers for the selected grade.",
      loadContent: async (scope, el) => {
        const data = await VIEW().fetchScopedJson("/api/assessment-academic/analytics/teacher-performance", scope);
        const rows = (data.rows || []).map((r) => [
          AA().escapeHtml(r.teacher_name || "—"),
          AA().escapeHtml(r.learning_area || "—"),
          AA().escapeHtml(r.mean != null ? Number(r.mean).toFixed(1) : "—"),
          AA().escapeHtml(r.grade_mean != null ? Number(r.grade_mean).toFixed(1) : "—"),
          AA().escapeHtml(r.delta != null ? (r.delta >= 0 ? `+${r.delta}` : String(r.delta)) : "—"),
          AA().escapeHtml(String(r.entries ?? "—"))
        ]);
        el.innerHTML = `
          <div class="aa-summary-grid">
            <div class="aa-summary-card"><span class="aa-summary-label">Teachers</span><strong>${data.teacher_count ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Grade mean</span><strong>${data.grade_mean ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Learners</span><strong>${data.learner_count ?? "—"}</strong></div>
          </div>
          <p class="small-note">Teacher register matched to learning-area performance · ${data.elapsed_ms}ms</p>
          ${VIEW().renderTable(["Teacher", "Learning area", "LA mean", "Grade mean", "Δ", "Entries"], rows)}`;
      }
    });
  }

  global.IMIS_AA_ACADEMIC_ANALYTICS_TEACHER_PERFORMANCE = { mount, sectionId: "teacher-performance" };
})(typeof window !== "undefined" ? window : globalThis);
