/** Learners Assessment Report — scoped batch view + PDF download */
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
      title: "Learners Assessment Report",
      description: "Per-learner assessment report — select batch and grade. Full two-copy PDF layout pending D1 build.",
      render: async (scope) => {
        const instQ = global.IMIS_AA_SCOPE?.instQ?.(scope.institution_id) || "";
        const data = await AA().fetchJson(
          `/api/assessment-academic/batch-status?batch_id=${scope.batch_id}${instQ}`
        );
        const grading = await AA().fetchJson(
          `/api/assessment-academic/result-processing/ranking?batch_id=${scope.batch_id}&grade=${encodeURIComponent(scope.grade)}${instQ}`
        );
        const top = (grading.learners || []).slice(0, 15);
        const rows = top.map((r) => [
          AA().escapeHtml(String(r.rank ?? "—")),
          AA().escapeHtml(r.full_name || "—"),
          AA().escapeHtml(r.stream || "—"),
          AA().escapeHtml(r.mean != null ? Number(r.mean).toFixed(1) : "—")
        ]);
        return `
          <p class="small-note">Batch ${AA().escapeHtml(data.batch?.batch_number || scope.batch_id)} · ${data.learners_with_marks ?? 0} with marks · ${grading.elapsed_ms ?? "—"}ms</p>
          <p class="small-note">Use Download PDF for institution merit document until per-learner two-copy cards (D1) ship.</p>
          ${global.IMIS_AA_SCOPED_VIEW.renderTable(["Rank", "Learner", "Stream", "Mean %"], rows)}`;
      }
    });
  }

  global.IMIS_AA_REPORTS_CENTRE_LEARNER_REPORT_CARDS = { mount, sectionId: "learner-report-cards" };
})(typeof window !== "undefined" ? window : globalThis);
