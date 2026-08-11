/** Progress Reports — longitudinal learner performance */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;
  const INST = () => global.IMIS_AA_INST_SCOPE;

  async function mount(container, options = {}) {
    await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-scoped-view.js"));
    return VIEW().mountScopedScreen(container, options, {
      title: "Progress Reports",
      description: "Longitudinal performance across exam batches — select batch, grade, then Apply.",
      loadContent: async (scope, el) => {
        if (!scope.batch_id || !scope.grade) {
          el.innerHTML = `<p class="small-note">Select batch and grade, then click Apply.</p>`;
          return;
        }
        const instQ = global.IMIS_AA_SCOPE?.instQ?.(scope.institution_id) || "";
        const list = await AA().fetchJson(
          `/api/assessment-academic/reports/batch-learners?batch_id=${scope.batch_id}&grade=${encodeURIComponent(scope.grade)}${instQ}`
        );
        const learners = list.learners || [];
        if (!learners.length) {
          el.innerHTML = `<p class="small-note">No learners in this scope.</p>`;
          return;
        }

        const learnerSelId = "aa-progress-learner-sel";
        el.innerHTML = `
          <div class="reg-field" style="max-width:420px;margin-bottom:12px">
            <label for="${learnerSelId}">Learner</label>
            <select id="${learnerSelId}" class="reg-input">
              ${learners.map((l) => `<option value="${AA().escapeHtml(String(l.learner_id))}">${AA().escapeHtml(l.full_name || "—")} (${AA().escapeHtml(l.admission_number || "—")})</option>`).join("")}
            </select>
          </div>
          <div data-aa-progress-out><div class="aa-loading">Loading progress report…</div></div>`;

        const out = el.querySelector("[data-aa-progress-out]");
        const sel = el.querySelector(`#${learnerSelId}`);

        async function loadProgress(learnerId) {
          if (!learnerId) {
            out.innerHTML = `<p class="small-note">Select a learner.</p>`;
            return;
          }
          out.innerHTML = `<div class="aa-loading">Loading progress report…</div>`;
          const data = await AA().fetchJson(
            `/api/assessment-academic/reports/progress/${learnerId}${INST()?.buildQuery?.(scope.institution_id) || ""}`
          );
          const trendRows = (data.performance_trend || []).map((t) => [
            AA().escapeHtml(t.academic_year || "—"),
            AA().escapeHtml(t.term || "—"),
            AA().escapeHtml(t.exam_session || "—"),
            AA().escapeHtml(t.avg != null ? String(t.avg) : "—"),
            AA().escapeHtml(String(t.subject_count ?? "—"))
          ]);
          out.innerHTML = `
            <div class="aa-summary-grid">
              <div class="aa-summary-card"><span class="aa-summary-label">Learner</span><strong>${AA().escapeHtml(data.learner?.full_name || "—")}</strong></div>
              <div class="aa-summary-card"><span class="aa-summary-label">Grade</span><strong>${AA().escapeHtml(data.learner?.grade || "—")}</strong></div>
              <div class="aa-summary-card"><span class="aa-summary-label">Sessions</span><strong>${(data.sessions || []).length}</strong></div>
            </div>
            ${VIEW().renderTable(["Year", "Term", "Session", "Avg %", "Subjects"], trendRows)}
            <p class="small-note">${data.elapsed_ms}ms</p>`;
        }

        sel.addEventListener("change", () => loadProgress(Number(sel.value || 0)));
        await loadProgress(Number(sel.value || learners[0]?.learner_id || 0));
      }
    });
  }

  global.IMIS_AA_REPORTS_CENTRE_PROGRESS_REPORTS = { mount, sectionId: "progress-reports" };
})(typeof window !== "undefined" ? window : globalThis);
