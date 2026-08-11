/** Assessment Intelligence — scoped alerts and insights */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;
  const BRIDGE = () => global.IMIS_AA_LEGACY_BRIDGE;

  async function mount(container, options = {}) {
    await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-scoped-view.js"));
    await VIEW().mountScopedScreen(container, options, {
      title: "Assessment Intelligence",
      description: "Scoped performance alerts, strengths and risks for the selected batch.",
      loadContent: async (scope, el) => {
        const data = await VIEW().fetchScopedJson("/api/assessment-academic/analytics/intelligence-summary", scope);
        const alerts = (data.alerts || [])
          .map((a) => `<div class="aa-alert aa-alert--${AA().escapeHtml(a.level || "info")}">${AA().escapeHtml(a.message)}</div>`)
          .join("");
        const topRows = (data.top_3_overall || []).map((r) => [
          AA().escapeHtml(String(r.rank ?? "—")),
          AA().escapeHtml(r.full_name || "—"),
          AA().escapeHtml(r.mean != null ? Number(r.mean).toFixed(1) : "—")
        ]);
        const topLa = data.top_learning_area;
        const weakLa = data.weakest_learning_area;
        el.innerHTML = `
          <div class="aa-summary-grid">
            <div class="aa-summary-card"><span class="aa-summary-label">Mean</span><strong>${data.summary?.mean_mark ?? "—"}</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Completion</span><strong>${data.summary?.completion_pct ?? "—"}%</strong></div>
            <div class="aa-summary-card"><span class="aa-summary-label">Learners</span><strong>${data.learner_count ?? "—"}</strong></div>
          </div>
          ${alerts ? `<div style="margin:12px 0">${alerts}</div>` : ""}
          <p class="small-note"><strong>Strongest LA:</strong> ${AA().escapeHtml(topLa?.learning_area || "—")} (${topLa?.mean ?? "—"}) ·
            <strong>Weakest LA:</strong> ${AA().escapeHtml(weakLa?.learning_area || "—")} (${weakLa?.mean ?? "—"}) · ${data.elapsed_ms}ms</p>
          ${topRows.length ? VIEW().renderTable(["Rank", "Learner", "Mean"], topRows) : ""}
          <div style="margin-top:14px" data-aa-aic-legacy></div>`;
        const legacyHost = el.querySelector("[data-aa-aic-legacy]");
        if (legacyHost && global.IMIS_ASSESSMENT_INTELLIGENCE?.mountCentre) {
          await global.IMIS_ASSESSMENT_INTELLIGENCE.mountCentre(legacyHost, { ...options, ...scope });
        } else if (legacyHost && BRIDGE()?.mountLegacyWorkflowTab) {
          await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-legacy-workflow-bridge.js"));
          await BRIDGE().mountLegacyWorkflowTab(legacyHost, "assessment-intelligence-centre", options, {
            title: "",
            embedMode: "section-only"
          });
        }
      }
    });
  }

  global.IMIS_AA_ACADEMIC_ANALYTICS_AI_INSIGHTS = { mount, sectionId: "ai-insights" };
})(typeof window !== "undefined" ? window : globalThis);
