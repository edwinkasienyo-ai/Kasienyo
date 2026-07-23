/**
 * IMIS Exam Phase 2 — Marking pipeline (Rev 323)
 * Delegates workflow tabs to IMIS_EXAM_WORKFLOW.
 */
(function (global) {
  const REV = "rev324";
  const WF_TABS = new Set(["exam-malpractice", "exam-entry", "moderation", "verification"]);
  const TABS = new Set([
    "exam-attendance", "marking", "moderation", "verification",
    "exam-malpractice", "exam-entry",
    "bulk-marks-upload", "mobile-marks-entry", "ocr-marks-capture", "digital-script-management"
  ]);

  function LK() { return global.IMIS_EXAM_LAYOUT_KIT || {}; }
  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div"); d.textContent = String(t ?? ""); return d.innerHTML;
  }

  function threePanel(title, left, center, right) {
    const kit = LK();
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "Present", value: 138, accent: "#16A34A" },
        { label: "Absent", value: 4, accent: "#B91C1C" },
        { label: "Pending marks", value: 23, accent: "#D97706" },
        { label: "Moderation", value: "HoD", accent: "#0D5E6E" }
      ]),
      panelRow: kit.buildExWorkspace(
        `<div class="ex-ws-panel"><h4>${esc(title)}</h4>${left}</div>`,
        `<div class="ex-ws-panel">${center}</div>`,
        `<div class="ex-ws-panel">${right}</div>`
      )
    });
  }

  const LEGACY_RENDERERS = {
    "exam-attendance": () => threePanel("Attendance", "<p>Session attendance roster.</p>", "<p>Mark present/absent.</p>", ""),
    marking: () => threePanel("Marking Center", "<p>Subject filter</p>", "<p>Rubric marking grid.</p>", ""),
    "bulk-marks-upload": () => threePanel("Bulk Upload", "", "<input type='file' />", ""),
    "mobile-marks-entry": () => threePanel("Mobile Entry", "", "<p>Touch-friendly grid.</p>", ""),
    "ocr-marks-capture": () => threePanel("OCR Capture", "", "<p>OCR queue.</p>", ""),
    "digital-script-management": () => threePanel("Digital Scripts", "", "<p>Script vault.</p>", "")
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
    return fn ? fn() : threePanel(tab, "", "<p class='small-note'>Marking submodule.</p>", "");
  }

  async function wire(root, tab) {
    if (WF_TABS.has(tab) && global.IMIS_EXAM_WORKFLOW?.wire) {
      return global.IMIS_EXAM_WORKFLOW.wire(root, tab);
    }
    global.IMIS_EXAM_CHARTS?.progressiveLoad?.(root);
  }

  global.IMIS_EXAM_MARKING = { REV, TABS, render, wire, hasTab };
})(typeof window !== "undefined" ? window : globalThis);
