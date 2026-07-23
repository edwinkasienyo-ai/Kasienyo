/**
 * IMIS Universal Dedicated Module Workspace (rev249).
 * One class — per-module config from server manifest.
 */
(function (global) {
  const REV = "rev249";
  const F = () => global.IMIS_EXAM_MODULE_FOUNDATION;
  const { ImisModuleFoundation, apiFetch, instQuery, esc, escAttr } = global.IMIS_EXAM_MODULE_FOUNDATION || {};

  if (!ImisModuleFoundation) return;

  const GROUP_STYLE = {
    Planning: { icon: "fa-calendar-check", color: "#2563eb", accent: "planning" },
    Curriculum: { icon: "fa-book-open", color: "#059669", accent: "curriculum" },
    Content: { icon: "fa-file-lines", color: "#7c3aed", accent: "content" },
    "Assessment Types": { icon: "fa-list-check", color: "#d97706", accent: "assessment" },
    Processing: { icon: "fa-gears", color: "#0891b2", accent: "processing" },
    Results: { icon: "fa-chart-line", color: "#16a34a", accent: "results" },
    Analytics: { icon: "fa-chart-pie", color: "#4f46e5", accent: "analytics" },
    AI: { icon: "fa-robot", color: "#9333ea", accent: "ai" },
    Operations: { icon: "fa-server", color: "#64748b", accent: "operations" },
    Compliance: { icon: "fa-shield-halved", color: "#b45309", accent: "compliance" },
    Extended: { icon: "fa-users-gear", color: "#0d9488", accent: "extended" },
    "Enterprise+": { icon: "fa-building-columns", color: "#1e3a8a", accent: "enterprise" },
    Core: { icon: "fa-cube", color: "#334155", accent: "core" },
    Teaching: { icon: "fa-chalkboard-user", color: "#ca8a04", accent: "teaching" },
    "Academic Operations": { icon: "fa-school", color: "#0284c7", accent: "acad-ops" },
    "Learner Academic Management": { icon: "fa-user-graduate", color: "#be185d", accent: "learner" },
    "Academic Analytics": { icon: "fa-chart-column", color: "#6366f1", accent: "acad-analytics" },
    "Academic AI": { icon: "fa-wand-magic-sparkles", color: "#a855f7", accent: "acad-ai" },
    "Academic Governance": { icon: "fa-scale-balanced", color: "#78716c", accent: "governance" }
  };

  function groupStyle(group) {
    return GROUP_STYLE[group] || GROUP_STYLE.Core;
  }

  function renderWorkflowPipeline(states, current) {
    const idx = Math.max(0, states.indexOf(current));
    return `<nav class="imis-exam-wf-pipeline" aria-label="Workflow pipeline">
      ${states.map((s, i) => {
        const cls = i < idx ? "done" : i === idx ? "active" : "";
        return `<span class="imis-exam-wf-pipeline__step imis-exam-wf-pipeline__step--${cls}" data-wf-step="${escAttr(s)}">${esc(s)}</span>`;
      }).join('<span class="imis-exam-wf-pipeline__sep" aria-hidden="true">→</span>')}
    </nav>`;
  }

  function renderRecordsTable(items) {
    if (!items?.length) {
      return `<p class="small-note">No records yet — use Create record or an operation below.</p>`;
    }
    return `<table class="imis-exam-table imis-exam-mod-table">
      <thead><tr><th>Title</th><th>Status</th><th>Grade</th><th>Updated</th></tr></thead>
      <tbody>${items.map((it) =>
        `<tr data-record-id="${escAttr(it.id)}">
          <td>${esc(it.title || it.name || it.id)}</td>
          <td><span class="imis-exam-status-pill">${esc(it.status || "Draft")}</span></td>
          <td>${esc(it.grade || "—")}</td>
          <td>${esc((it.updated_at || it.created_at || "").slice(0, 16))}</td>
        </tr>`
      ).join("")}</tbody>
    </table>`;
  }

  function renderAuditFeed(entries) {
    if (!entries?.length) return `<p class="small-note">No audit events for this module yet.</p>`;
    return `<ul class="imis-exam-audit-feed">${entries.map((e) =>
      `<li><time>${esc((e.at || e.created_at || "").slice(0, 19))}</time> <strong>${esc(e.mutation || e.action)}</strong> <span class="small-note">${esc(e.actor || "")}</span></li>`
    ).join("")}</ul>`;
  }

  class ImisDedicatedModuleWorkspace extends ImisModuleFoundation {
    constructor(options = {}) {
      const entry = options.manifestEntry || options;
      const style = groupStyle(entry.group);
      super({
        moduleId: entry.examTab,
        label: entry.label || entry.examTab,
        apiBase: `/api/${entry.engine || "exam"}-engine/${entry.examTab}`,
        icon: style.icon,
        workflowStates: entry.workflowStates || ["Draft", "Active", "Archived"],
        initialState: (entry.workflowStates || [])[0] || "Draft"
      });
      this.manifestEntry = entry;
      this.groupStyle = style;
      this._workspaceData = null;
    }

    async fetchData() {
      let data = await apiFetch(`${this.apiBase}/workspace${instQuery()}`);
      if (!data.items?.length) {
        try {
          await apiFetch(`/api/exam-engine/demo-data${instQuery()}`, {
            method: "POST",
            body: JSON.stringify({
              tab: this.manifestEntry.examTab,
              engine: this.manifestEntry.engine || "exam"
            })
          });
          data = await apiFetch(`${this.apiBase}/workspace${instQuery()}`);
        } catch (_) { /* optional seed */ }
      }
      this._workspaceData = data;
      if (data.workflow_state) this.workflow.state = data.workflow_state;
      return data;
    }

    buildDedicatedHTML(data) {
      const entry = this.manifestEntry;
      const style = this.groupStyle;
      const states = data.workflowStates || entry.workflowStates || this.workflowStates;
      const wf = data.workflow_state || this.workflow.state;
      const kpis = [
        { id: "total", label: "Total records", value: data.kpis?.total ?? data.total ?? 0 },
        { id: "draft", label: "Draft", value: data.kpis?.draft ?? 0 },
        { id: "pending", label: "Pending", value: data.kpis?.pending ?? 0 },
        { id: "published", label: "Published", value: data.kpis?.published ?? 0 },
        { id: "phase", label: "Phase", value: entry.phase ?? data.phase ?? "—" },
        { id: "wf", label: "Workflow", value: wf }
      ];
      const ops = data.operations || entry.operations || [];
      const productionBtn = data.productionTab
        ? `<button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-open-production><i class="fa-solid fa-arrow-up-right-from-square"></i> Open production tools</button>`
        : "";

      return `<div class="imis-exam-dedicated imis-exam-dedicated--${escAttr(style.accent)}" style="--mod-accent:${escAttr(style.color)}">
        <header class="imis-exam-mod-header imis-exam-mod-header--dedicated">
          <h5><i class="fa-solid ${escAttr(style.icon)}" style="color:${escAttr(style.color)}"></i> ${esc(entry.label)}</h5>
          <p class="small-note">${esc(entry.group)} · Phase ${esc(entry.phase)} · ${esc(entry.engine)} engine</p>
          <span class="imis-exam-wf-badge">State: <strong data-wf-state>${esc(wf)}</strong></span>
          ${productionBtn}
        </header>
        ${renderWorkflowPipeline(states, wf)}
        ${this.analytics.renderKpis(kpis)}
        <div class="imis-exam-dedicated-ops" role="toolbar" aria-label="Module operations">
          ${ops.map((op) =>
            `<button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-mod-op="${escAttr(op.id)}" title="${escAttr(op.label)}">${esc(op.label)}</button>`
          ).join("")}
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-foundation-refresh><i class="fa-solid fa-rotate"></i> Refresh</button>
        </div>
        <section class="imis-exam-dedicated-section">
          <h6>Records</h6>
          ${renderRecordsTable(data.items)}
        </section>
        <section class="imis-exam-dedicated-section">
          <h6>Create record</h6>
          <form class="exam-gen-pane-gold imis-exam-dedicated-create" id="dedicatedCreateForm">
            <div class="exam-gen-row exam-gen-row--3">
              <label><span>Title</span><input name="title" required placeholder="Record title" /></label>
              <label><span>Grade</span><input name="grade" placeholder="e.g. Grade 6" /></label>
              <label><span>Description</span><input name="description" placeholder="Notes" /></label>
            </div>
            <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Create record</button>
          </form>
        </section>
        <section class="imis-exam-dedicated-section">
          <h6>Audit feed</h6>
          ${renderAuditFeed(data.audit_feed)}
        </section>
        ${this.notifications.renderAlerts(data.alerts || [])}
      </div>`;
    }

    async init(container) {
      this.container = container || this.container;
      if (!this.container) return;
      await this.loadConfig();
      const ui = this.restoreUIState();
      const data = await this.fetchData();
      const inner = this.buildDedicatedHTML(data, ui);
      const LK = global.IMIS_EXAM_LAYOUT_KIT;
      if (LK?.buildExModuleShell) {
        const entry = this.manifestEntry || {};
        const kpis = [
          { label: "Total records", value: data.kpis?.total ?? data.total ?? 0, accent: "#F5A623" },
          { label: "Draft", value: data.kpis?.draft ?? 0, accent: "#64748B" },
          { label: "Pending", value: data.kpis?.pending ?? 0, accent: "#D97706", delta: "Awaiting action" },
          { label: "Published", value: data.kpis?.published ?? 0, accent: "#16A34A" },
          { label: "Phase", value: entry.phase ?? data.phase ?? "—", accent: "#0D5E6E" },
          { label: "Workflow", value: data.workflow_state || this.workflow.state, accent: "#6366F1" }
        ];
        this.container.innerHTML = LK.buildExModuleShell({
          kpiStrip: LK.buildExKpiStrip(kpis),
          chartRow: LK.buildExChartRow([
            { title: `${entry.label || this.label} — Activity`, accent: "#F5A623" },
            { title: "Workflow Status", accent: "#0D5E6E" },
            { title: "Records Trend", accent: "#0891B2" },
            { title: "Alerts", accent: "#B91C1C" }
          ]),
          body: `<div class="ex-ws-center-inner">${inner}</div>`
        });
      } else {
        this.container.innerHTML = inner;
      }
      this.bindEvents();
      this.startWorkflowMonitor();
      await this.audit.log("WORKSPACE_LOADED", { label: this.label });
    }

    bindEvents() {
      super.bindEvents();
      const entry = this.manifestEntry;

      this.container?.querySelector("[data-open-production]")?.addEventListener("click", () => {
        const tab = this._workspaceData?.productionTab || entry.productionTab;
        if (!tab || !global.IMIS_EXAM_ENGINE?.openLegacyExamTab) return;
        void global.IMIS_EXAM_ENGINE.openLegacyExamTab({
          examTab: entry.examTab,
          legacyTab: tab,
          handler: "workspace",
          label: entry.label,
          _productionOnly: true
        });
      });

      this.container?.querySelectorAll("[data-mod-op]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const opId = btn.getAttribute("data-mod-op");
          btn.disabled = true;
          try {
            await apiFetch(`${this.apiBase}/operations/${opId}${instQuery()}`, {
              method: "POST",
              body: JSON.stringify({})
            });
            await this.audit.log("OPERATION", { opId });
            await this.init(this.container);
          } catch (err) {
            alert(err.message || "Operation failed");
          } finally {
            btn.disabled = false;
          }
        });
      });

      this.container?.querySelectorAll("[data-wf-step]").forEach((step) => {
        step.addEventListener("dblclick", async () => {
          const to = step.getAttribute("data-wf-step");
          try {
            await apiFetch(`${this.apiBase}/workflow/transition${instQuery()}`, {
              method: "POST",
              body: JSON.stringify({ to })
            });
            this.workflow.transition(to);
            await this.init(this.container);
          } catch (err) {
            alert(err.message || "Transition failed");
          }
        });
      });

      this.container?.querySelector("#dedicatedCreateForm")?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const form = ev.target;
        const fd = new FormData(form);
        try {
          await apiFetch(`${this.apiBase}/operations/create${instQuery()}`, {
            method: "POST",
            body: JSON.stringify({
              title: fd.get("title"),
              grade: fd.get("grade"),
              description: fd.get("description")
            })
          });
          form.reset();
          await this.init(this.container);
        } catch (err) {
          alert(err.message || "Create failed");
        }
      });
    }
  }

  global.IMIS_EXAM_UNIVERSAL_WORKSPACE = {
    REV,
    ImisDedicatedModuleWorkspace,
    groupStyle,
    GROUP_STYLE
  };
})(typeof window !== "undefined" ? window : globalThis);
