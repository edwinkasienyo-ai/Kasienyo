/** Exam Verification — batch marks completeness check */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const SHELL = () => global.IMIS_AA_RESULT_REPORT_SHELL;

  async function mount(container, options = {}) {
    const v = AA().moduleRev?.() || "603-aa-audit-complete";
    if (!SHELL()?.mountResultScreen) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-result-report-shell.js?v=${v}`);
    }
    return SHELL().mountResultScreen(container, options, {
      title: "Exam Verification",
      description: "Batch registration vs marks coverage before merit publication.",
      render: async (scope) => {
        const instQ = global.IMIS_AA_SCOPE?.instQ?.(scope.institution_id) || "";
        const data = await AA().fetchJson(
          `/api/assessment-academic/batch-status?batch_id=${scope.batch_id}${instQ}`
        );
        const grades = data.grades || [];
        const rows = grades.map((g) => [
          AA().escapeHtml(g.grade || "—"),
          AA().escapeHtml(String(g.registered ?? "—")),
          AA().escapeHtml(String(g.with_marks ?? "—")),
          AA().escapeHtml(g.completion_pct != null ? `${g.completion_pct}%` : "—")
        ]);
        return `
          <div class="aa-summary-grid">
            <div class="aa-summary-card"><span class="aa-summary-label">Batch</span><strong>${AA().escapeHtml(data.batch?.batch_number || String(scope.batch_id))}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Registered</span><strong>${data.registered_learners ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">With marks</span><strong>${data.learners_with_marks ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Status</span><strong>${AA().escapeHtml(data.batch?.status || "—")}</strong></div>
          </div>
          ${global.IMIS_AA_SCOPED_VIEW?.renderTable
            ? global.IMIS_AA_SCOPED_VIEW.renderTable(["Grade", "Registered", "With marks", "Completion"], rows)
            : ""}
          <p class="small-note">Full verification workflow (sign-off trail) remains in legacy Examination & Assessment.</p>`;
      }
    });
  }

  global.IMIS_AA_RESULT_PROCESSING_VERIFICATION = { mount, sectionId: "verification" };
})(typeof window !== "undefined" ? window : globalThis);
