(function (global) {
  "use strict";
  function makePromoTab(globalKey, sectionId, title, showRanking) {
    async function mount(container, options = {}) {
      const AA = global.IMIS_AA_SHARED;
      await AA.loadScript(AA.revUrl("/js/modules/assessment-academic/aa-scoped-view.js"));
      const VIEW = global.IMIS_AA_SCOPED_VIEW;
      return VIEW.mountScopedScreen(container, options, {
        title,
        description: "Scoped grade performance preview for promotion decisions.",
        loadContent: async (scope, el) => {
          const [data, ranking] = await Promise.all([
            VIEW.fetchScopedJson("/api/assessment-academic/performance-summary", scope),
            showRanking
              ? VIEW.fetchScopedJson("/api/assessment-academic/result-processing/ranking", scope)
              : Promise.resolve(null)
          ]);
          let tableHtml = "";
          if (showRanking && ranking?.learners?.length) {
            const bottom = [...ranking.learners].sort((a, b) => (b.rank || 0) - (a.rank || 0)).slice(0, 10);
            const top = (ranking.learners || []).slice(0, 10);
            const mkRows = (rows) =>
              rows.map((r) => [
                AA.escapeHtml(String(r.rank ?? "—")),
                AA.escapeHtml(r.full_name || "—"),
                AA.escapeHtml(r.mean != null ? Number(r.mean).toFixed(1) : "—"),
                AA.escapeHtml(r.overall || "—")
              ]);
            tableHtml = `
              <h4 style="margin-top:14px">Top performers</h4>
              ${VIEW.renderTable(["Rank", "Learner", "Mean", "Band"], mkRows(top))}
              <h4 style="margin-top:14px">At-risk (lowest ranks)</h4>
              ${VIEW.renderTable(["Rank", "Learner", "Mean", "Band"], mkRows(bottom))}`;
          }
          el.innerHTML = `
            <div class="aa-summary-grid">
              <div class="aa-summary-card"><span class="aa-summary-label">Batch</span><strong>${AA.escapeHtml(scope.batch_number || String(scope.batch_id))}</strong></div>
              <div class="aa-summary-card"><span class="aa-summary-label">Registered</span><strong>${data.registered_learners ?? "—"}</strong></div>
              <div class="aa-summary-card"><span class="aa-summary-label">With marks</span><strong>${data.learners_with_marks ?? "—"}</strong></div>
              <div class="aa-summary-card"><span class="aa-summary-label">Mean</span><strong>${data.mean_mark ?? "—"}</strong></div>
            </div>
            ${tableHtml || `<p class="small-note">${data.registered_learners ? `${data.registered_learners} registered — run Automatic Grading for rank lists.` : "Select a batch with a nominal roll."}</p>`}
            <p class="small-note">Full promotion rules engine remains in legacy Examination & Assessment until ported.</p>`;
        }
      });
    }
    global[globalKey] = { mount, sectionId };
  }
  makePromoTab("IMIS_AA_ACADEMIC_PROMOTION_PROMOTION_PROCESSING", "promotion-processing", "Promotion Processing", true);
  makePromoTab("IMIS_AA_ACADEMIC_PROMOTION_TRANSITION_PROCESSING", "transition-processing", "Transition Processing", true);
  makePromoTab("IMIS_AA_ACADEMIC_PROMOTION_GRADUATION", "graduation", "Graduation", false);
  makePromoTab("IMIS_AA_ACADEMIC_PROMOTION_ACADEMIC_HISTORY", "academic-history", "Academic History", false);
  makePromoTab("IMIS_AA_ACADEMIC_PROMOTION_ALUMNI_RECORDS", "alumni-records", "Alumni Records", false);
})(typeof window !== "undefined" ? window : globalThis);
