/**
 * IMIS Exam Layout Kit — horizontal enterprise workspace builders (Rev 300).
 */
(function (global) {
  const REV = "rev300";

  const EXAM_DEMO_STATS = {
    totalExams: 142,
    examsDelta: "12%",
    pendingApproval: 8,
    pendingMarking: 23,
    releasedResults: 67,
    releasedDelta: "5",
    cbcCompletion: 78,
    cbcDelta: "3",
    atRisk: 14,
    upcomingExams: 3,
    verifiedToday: 6,
    meanScore: 72.4,
    gradeDistribution: { A: 12, B: 28, C: 38, D: 16, E: 6 },
    cbcBands: { EE: 16.6, ME: 45.2, AE: 23.7, BE: 11.4, EM: 4.0 },
    performanceTrend: [68.2, 70.1, 72.4],
    examStatus: { draft: 23, submitted: 45, released: 67, archived: 7 },
    institutionName: "Sample Primary School — Nairobi"
  };

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function deltaClass(delta = "") {
    const d = String(delta).toLowerCase();
    if (d.includes("▲") || d.includes("up") || d.includes("✅")) return "up";
    if (d.includes("▼") || d.includes("down") || d.includes("🔴")) return "down";
    if (d.includes("🟡") || d.includes("urgent") || d.includes("⚠")) return "warn";
    return "flat";
  }

  function buildExKpiCard(label, value, accent, delta) {
    const ac = accent || "#F5A623";
    const dc = deltaClass(delta);
    return `<div class="ex-kpi" style="--ac:${escAttr(ac)}">
      <div class="ex-kpi__val">${esc(value ?? "—")}</div>
      <div class="ex-kpi__lbl">${esc(label)}</div>
      ${delta ? `<div class="ex-kpi__delta ${dc}">${esc(delta)}</div>` : ""}
    </div>`;
  }

  function buildExKpiStrip(cards = []) {
    if (!cards.length) return "";
    return `<div class="ex-kpi-strip">${cards.map((c) =>
      buildExKpiCard(c.label, c.value, c.accent, c.delta)
    ).join("")}</div>`;
  }

  function buildExChartCard(title, accent, canvasId, badge) {
    const ac = accent || "#0D5E6E";
    const body = canvasId
      ? `<canvas id="${escAttr(canvasId)}"></canvas>`
      : `<div class="ex-chart__placeholder">Chart area</div>`;
    return `<div class="ex-chart" style="--ac:${escAttr(ac)}">
      <div class="ex-chart__hdr">
        <span class="ex-chart__ttl">${esc(title)}</span>
        ${badge ? `<span class="ex-badge ${escAttr(badge.cls || "ex-badge-live")}">${esc(badge.text)}</span>` : ""}
      </div>
      <div class="ex-chart__body">${body}</div>
    </div>`;
  }

  function buildExChartRow(charts = []) {
    if (!charts.length) return "";
    return `<div class="ex-chart-row">${charts.map((c) =>
      buildExChartCard(c.title, c.accent, c.canvasId, c.badge)
    ).join("")}</div>`;
  }

  function buildExFilterRow(filters = {}) {
    const {
      years = ["2025/26"],
      terms = ["Term 2"],
      grades = ["All Grades"],
      streams = ["All Streams"],
      subjects = ["All Subjects"],
      showExport = true,
      showPrint = true,
      searchPlaceholder = "Search…"
    } = filters;
    const mkOpts = (arr) => arr.map((o) => `<option>${esc(o)}</option>`).join("");
    return `<div class="ex-filter-row">
      <select aria-label="Year">${mkOpts(years)}</select>
      <select aria-label="Term">${mkOpts(terms)}</select>
      <select aria-label="Grade">${mkOpts(grades)}</select>
      <select aria-label="Stream">${mkOpts(streams)}</select>
      <select aria-label="Subject">${mkOpts(subjects)}</select>
      <input class="ex-search" type="search" placeholder="${escAttr(searchPlaceholder)}" />
      ${showExport ? `<button type="button" class="ex-btn-sm ex-btn-export">📥 Export</button>` : ""}
      ${showPrint ? `<button type="button" class="ex-btn-sm ex-btn-print">🖨 Print</button>` : ""}
    </div>`;
  }

  function buildExApprovalChain(steps = []) {
    const defaultSteps = [
      { role: "👩‍🏫 Teacher", status: "✅ Submitted (42)", state: "done" },
      { role: "👨‍💼 HoD", status: "🟡 Reviewing (8)", state: "active" },
      { role: "👩‍💼 Deputy", status: "⏳ Waiting (4)", state: "pending" },
      { role: "🏛 Principal", status: "⏳ Waiting (6)", state: "pending" }
    ];
    const list = steps.length ? steps : defaultSteps;
    return `<div class="ex-approval-chain">${list.map((s, i) =>
      `${i ? `<span class="ex-appr-arrow">→</span>` : ""}<div class="ex-appr-step ${escAttr(s.state || "pending")}">
        <span class="role">${esc(s.role)}</span>
        <span class="status">${esc(s.status)}</span>
      </div>`
    ).join("")}</div>`;
  }

  function buildExTable(columns = [], rows = []) {
    const heads = columns.map((c) => `<th>${esc(typeof c === "string" ? c : c.label)}</th>`).join("");
    const body = rows.length
      ? rows.map((row) =>
          `<tr>${(Array.isArray(row) ? row : columns.map((c) => {
            const key = typeof c === "string" ? c : c.key;
            return row[key];
          })).map((cell) => `<td>${cell ?? "—"}</td>`).join("")}</tr>`
        ).join("")
      : `<tr><td colspan="${Math.max(columns.length, 1)}">No records</td></tr>`;
    return `<table class="ex-table"><thead><tr>${heads}</tr></thead><tbody>${body}</tbody></table>`;
  }

  function buildExActionBar(actions = []) {
    if (!actions.length) return "";
    return `<div class="ex-action-bar">${actions.map((a) =>
      `<button type="button" class="ex-btn-sm" data-ex-action="${escAttr(a.id || a.label)}">${esc(a.label)}</button>`
    ).join("")}</div>`;
  }

  function buildExModuleShell(options = {}) {
    const {
      kpiStrip = "",
      chartRow = "",
      filterRow = "",
      body = "",
      table = "",
      actionBar = "",
      approvalChain = "",
      panelRow = ""
    } = options;
    return `<div class="ex-module-shell" data-ex-shell="${REV}" data-ex-progressive="1">
      ${kpiStrip}
      ${approvalChain}
      ${chartRow}
      ${actionBar}
      ${filterRow}
      ${panelRow || body}
      ${table}
      ${panelRow ? body : ""}
    </div>`;
  }

  function buildExWorkspace(left = "", center = "", right = "") {
    return `<div class="ex-workspace">
      <div class="ex-ws-left">${left}</div>
      <div class="ex-ws-center">${center}</div>
      <div class="ex-ws-right">${right}</div>
    </div>`;
  }

  global.IMIS_EXAM_LAYOUT_KIT = {
    REV,
    EXAM_DEMO_STATS,
    buildExKpiCard,
    buildExKpiStrip,
    buildExChartCard,
    buildExChartRow,
    buildExFilterRow,
    buildExApprovalChain,
    buildExTable,
    buildExActionBar,
    buildExModuleShell,
    buildExWorkspace
  };
})(typeof window !== "undefined" ? window : globalThis);
