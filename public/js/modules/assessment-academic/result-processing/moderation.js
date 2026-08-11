/** Moderation & Merit Hub — batch moderation summary + actions */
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
      title: "Moderation & Merit Hub",
      description: "Batch marks completion and performance summary before merit publication.",
      render: async (scope) => {
        const [summary, grading] = await Promise.all([
          VIEW().fetchScopedJson("/api/assessment-academic/performance-summary", scope),
          VIEW().fetchScopedJson("/api/assessment-academic/result-processing/subject-analysis", scope)
        ]);
        const laRows = Object.entries(grading.learning_area_means || {})
          .slice(0, 12)
          .map(([la, stat]) => [
            AA().escapeHtml(la),
            AA().escapeHtml(stat.mean != null ? Number(stat.mean).toFixed(1) : "—")
          ]);
        return `
          <div class="aa-summary-grid">
            <div class="aa-summary-card"><span class="aa-summary-label">Registered</span><strong>${summary.registered_learners ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">With marks</span><strong>${summary.learners_with_marks ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Completion</span><strong>${summary.marks_completion_pct ?? "—"}%</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Institution mean</span><strong>${summary.institution_mean ?? summary.mean_mark ?? "—"}</strong></div>
          </div>
          <p class="small-note">Batch ${AA().escapeHtml(summary.batch_meta?.batch_number || scope.batch_id)} · ${summary.learning_area_count ?? 0} learning areas</p>
          ${VIEW().renderTable(["Learning area", "Mean %"], laRows)}`;
      }
    });
  }

  global.IMIS_AA_RESULT_PROCESSING_MODERATION = { mount, sectionId: "moderation" };
})(typeof window !== "undefined" ? window : globalThis);
