/** Batch Status (Approval Centre) — batch gate summary + actions */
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
      title: "Batch Status",
      description: "Registrations vs marks entered — readiness for merit publication.",
      render: async (scope) => {
        const instQ = global.IMIS_AA_SCOPE?.instQ?.(scope.institution_id) || "";
        const data = await AA().fetchJson(
          `/api/assessment-academic/batch-status?batch_id=${scope.batch_id}${instQ}`
        );
        const b = data.batch || {};
        return `
          <div class="aa-summary-grid">
            <div class="aa-summary-card"><span class="aa-summary-label">Batch</span><strong>${AA().escapeHtml(b.batch_number || "—")}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Status</span><strong>${AA().escapeHtml(b.status || "—")}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Registered</span><strong>${data.registrations ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">With marks</span><strong>${data.learners_with_marks ?? "—"}</strong></div>
          </div>
          <p class="small-note">${AA().escapeHtml(b.academic_year || "")} · ${AA().escapeHtml(b.term || "")} · ${AA().escapeHtml(b.exam_session || "")} · ${AA().escapeHtml(b.grade || "")}</p>`;
      }
    });
  }

  global.IMIS_AA_RESULT_PROCESSING_APPROVAL_CENTRE = { mount, sectionId: "approval-centre" };
})(typeof window !== "undefined" ? window : globalThis);
