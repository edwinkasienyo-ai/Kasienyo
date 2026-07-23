/**
 * IMIS Exam Phase 4 — Analytics renderers (Rev 300)
 */
(function (global) {
  const REV = "rev300";
  const TABS = new Set([
    "analytics", "cbc-analytics", "competency-analytics", "institutional-analytics",
    "department-analytics", "teacher-analytics", "learner-analytics", "assessment-trend-analytics",
    "risk-prediction-analytics", "county-analytics", "national-analytics", "national-benchmarking"
  ]);
  const SUPER_ROLES = new Set(["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "MOD"]);
  const GATED_TABS = new Set(["county-analytics", "national-analytics", "national-benchmarking"]);

  function LK() { return global.IMIS_EXAM_LAYOUT_KIT || {}; }
  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div"); d.textContent = String(t ?? ""); return d.innerHTML;
  }
  function roleKey() {
    return String(global.portalContext?.role || global.dashboardAuthenticatedRoleHint || "").trim().toUpperCase().replace(/\s+/g, "_");
  }
  function isGatedVisible(tab) {
    if (!GATED_TABS.has(tab)) return true;
    return SUPER_ROLES.has(roleKey());
  }

  function chartRow(prefix) {
    const p = prefix || "ex-an";
    return LK().buildExChartRow([
      { title: "Mean trend", canvasId: `${p}-trend`, accent: "#F5A623" },
      { title: "Grade distribution", canvasId: `${p}-grade`, accent: "#0D5E6E" },
      { title: "CBC bands", canvasId: `${p}-cbc`, accent: "#0891B2" },
      { title: "Stream comparison", canvasId: `${p}-stream`, accent: "#7C3AED" }
    ]);
  }

  function analyticsShell(title, body) {
    const kit = LK();
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "Mean score", value: "72.4%", accent: "#F5A623" },
        { label: "Top subject", value: "Maths", accent: "#16A34A" },
        { label: "Weakest", value: "Kiswahili", accent: "#B91C1C" },
        { label: "At risk", value: 47, accent: "#D97706" }
      ]),
      chartRow: chartRow(title.replace(/\s+/g, "-").toLowerCase().slice(0, 8)),
      filterRow: kit.buildExFilterRow ? kit.buildExFilterRow() : "",
      panelRow: kit.buildExWorkspace(
        `<div class="ex-ws-panel"><h4>Filters</h4><p>Year · Term · Grade · Stream</p></div>`,
        `<div class="ex-ws-panel"><h4>${esc(title)}</h4>${body || "<p>Institution-scoped analytics.</p>"}</div>`,
        `<div class="ex-ws-panel"><h4>Export</h4><button type="button" class="ex-btn-sm" data-ex-an-refresh>Refresh cache</button></div>`
      )
    });
  }

  function gatedMessage() {
    return `<div class="ex-module-shell"><p class="small-note">County/National analytics require Ministry or Super System Developer role.</p></div>`;
  }

  const RENDERERS = {
    analytics: () => analyticsShell("Examination Analytics Center"),
    "cbc-analytics": () => analyticsShell("CBC Analytics"),
    "competency-analytics": () => analyticsShell("Competency Analytics"),
    "institutional-analytics": () => analyticsShell("Institution Analytics"),
    "department-analytics": () => analyticsShell("Department Analytics"),
    "teacher-analytics": () => analyticsShell("Teacher Analytics"),
    "learner-analytics": () => analyticsShell("Learner Analytics"),
    "assessment-trend-analytics": () => analyticsShell("Assessment Trends"),
    "risk-prediction-analytics": () => analyticsShell("Risk Prediction"),
    "county-analytics": () => isGatedVisible("county-analytics") ? analyticsShell("County Analytics") : gatedMessage(),
    "national-analytics": () => isGatedVisible("national-analytics") ? analyticsShell("National Analytics") : gatedMessage(),
    "national-benchmarking": () => isGatedVisible("national-benchmarking") ? analyticsShell("National Benchmarking") : gatedMessage()
  };

  function render(tab) { return (RENDERERS[tab] || RENDERERS.analytics)(); }

  function wire(root, tab) {
    if (!root || (GATED_TABS.has(tab) && !isGatedVisible(tab))) return;
    global.IMIS_EXAM_CHARTS?.progressiveLoad?.(root);
    const prefix = (tab || "analytics").slice(0, 8);
    global.IMIS_EXAM_CHARTS?.initChartRow?.(root, [
      { id: `ex-an-trend`, type: "line" },
      { id: `ex-an-grade`, type: "doughnut" },
      { id: `ex-an-cbc`, type: "bar" },
      { id: `ex-an-stream`, type: "bar" }
    ]);
    root.querySelector("[data-ex-an-refresh]")?.addEventListener("click", async () => {
      if (typeof request === "function") {
        try { await request(`/api/exam-engine/analytics/refresh/${tab || "overview"}`, { method: "POST", body: "{}" }); } catch (_) { /* demo */ }
      }
    });
  }

  global.IMIS_EXAM_ANALYTICS = { REV, TABS, RENDERERS, render, wire, hasTab: (t) => TABS.has(t), isGatedVisible, GATED_TABS };
})(typeof window !== "undefined" ? window : globalThis);
