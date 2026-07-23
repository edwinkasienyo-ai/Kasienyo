/**
 * IMIS Exam Phase 3 — Results processing (Rev 323)
 * Delegates workflow tabs to IMIS_EXAM_WORKFLOW.
 */
(function (global) {
  const REV = "rev324";
  const WF_TABS = new Set([
    "merit-list", "final-merit-list", "subject-analysis", "stream-analysis",
    "transcripts", "report-cards", "gradebook", "ranking", "exam-results-hub", "result-database"
  ]);
  const TABS = new Set([
    "results-processing", "gradebook", "ranking", "position", "report-cards", "transcripts",
    "promotion", "merit-list", "final-merit-list", "subject-analysis", "stream-analysis", "department-analysis",
    "bulk-operations-center", "data-validation-engine", "exam-results-hub"
  ]);

  function LK() { return global.IMIS_EXAM_LAYOUT_KIT || {}; }
  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div"); d.textContent = String(t ?? ""); return d.innerHTML;
  }

  function shell(title, center) {
    const kit = LK();
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "Mean", value: "72.4%", accent: "#F5A623" },
        { label: "Ranked", value: 142, accent: "#0D5E6E" }
      ]),
      panelRow: kit.buildExWorkspace("", `<div class="ex-ws-panel"><h4>${esc(title)}</h4>${center}</div>`, "")
    });
  }

  const LEGACY_RENDERERS = {
    "results-processing": () => shell("Results Processing", "<p>Batch analytics center.</p>"),
    position: () => shell("Position", "<p>Position by stream cohort.</p>"),
    promotion: () => shell("Promotion", "<p>Rules-based promotion.</p>"),
    "department-analysis": () => shell("Department Analysis", "<p>Department aggregates.</p>"),
    "bulk-operations-center": () => shell("Bulk Operations", "<p>Batch operations.</p>"),
    "data-validation-engine": () => shell("Data Validation", "<p>Pre-release validation.</p>")
  };

  function hasTab(t) {
    if (WF_TABS.has(t) && global.IMIS_EXAM_WORKFLOW?.hasTab?.(t)) return true;
    return TABS.has(t);
  }

  function render(tab) {
    if (WF_TABS.has(tab) && global.IMIS_EXAM_WORKFLOW?.render) {
      return global.IMIS_EXAM_WORKFLOW.render(tab);
    }
    const fn = LEGACY_RENDERERS[tab];
    return fn ? fn() : shell(tab, "<p class='small-note'>Results submodule.</p>");
  }

  async function wire(root, tab) {
    if (WF_TABS.has(tab) && global.IMIS_EXAM_WORKFLOW?.wire) {
      return global.IMIS_EXAM_WORKFLOW.wire(root, tab);
    }
    global.IMIS_EXAM_CHARTS?.progressiveLoad?.(root);
  }

  global.IMIS_EXAM_RESULTS = { REV, TABS, render, wire, hasTab };
})(typeof window !== "undefined" ? window : globalThis);
