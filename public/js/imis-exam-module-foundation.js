/**
 * IMIS Exam/Academic Module Foundation — per-module 8-pillar template (rev249).
 */
(function (global) {
  const REV = "rev249";

  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function ctx() {
    return global.IMIS_EXAM_ACADEMIC_CONTEXT || {};
  }

  function instQuery() {
    const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || ctx().institution_id || 0);
    return inst ? `?institution_id=${inst}` : "";
  }

  async function apiFetch(path, opts = {}) {
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {})
      }
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  class ModuleWorkflow {
    constructor(moduleId, states = [], initial = "draft") {
      this.moduleId = moduleId;
      this.states = states;
      this.state = initial;
    }
    transition(next) {
      if (!this.states.includes(next)) return false;
      this.state = next;
      return true;
    }
    monitorIntervalMs = 30_000;
  }

  class ModuleAuditTrail {
    constructor(moduleId, apiBase) {
      this.moduleId = moduleId;
      this.apiBase = apiBase;
      this.local = [];
    }
    async log(action, detail = {}) {
      const entry = { action, module: this.moduleId, at: new Date().toISOString(), detail };
      this.local.unshift(entry);
      try {
        await apiFetch(`${this.apiBase}/audit-log`, {
          method: "POST",
          body: JSON.stringify(entry)
        });
      } catch (_) { /* file-backed audit on server */ }
      return entry;
    }
  }

  class ModuleAnalytics {
    constructor(moduleId) {
      this.moduleId = moduleId;
      this.metrics = {};
    }
    setMetric(key, value) {
      this.metrics[key] = value;
    }
    renderKpis(kpis = []) {
      return `<div class="imis-exam-dedicated-kpis">${kpis.map((k) =>
        `<article class="imis-exam-kpi-card" data-kpi-id="${escAttr(k.id)}"><span class="imis-exam-kpi-card__label">${esc(k.label)}</span><strong class="imis-exam-kpi-card__value">${esc(k.value ?? "—")}</strong></article>`
      ).join("")}</div>`;
    }
  }

  class ModuleNotifications {
    constructor(moduleId) {
      this.moduleId = moduleId;
    }
    renderAlerts(alerts = []) {
      if (!alerts.length) return `<p class="small-note">No active alerts.</p>`;
      return `<ul class="imis-exam-foundation-alerts">${alerts.map((a) =>
        `<li class="imis-exam-foundation-alerts__item imis-exam-foundation-alerts__item--${escAttr(a.tone || "info")}">${esc(a.message)}</li>`
      ).join("")}</ul>`;
    }
  }

  class ModuleArchive {
    constructor(moduleId, apiBase) {
      this.moduleId = moduleId;
      this.apiBase = apiBase;
    }
    async list() {
      try {
        const data = await apiFetch(`${this.apiBase}/archive${instQuery()}`);
        return data.items || [];
      } catch (_) {
        return [];
      }
    }
  }

  class ImisModuleFoundation {
    constructor(options = {}) {
      this.moduleId = options.moduleId || "module";
      this.apiBase = options.apiBase || `/api/exam-engine/${this.moduleId}`;
      this.label = options.label || this.moduleId;
      this.icon = options.icon || "fa-cube";
      this.workflowStates = options.workflowStates || ["draft", "active", "archived"];
      this.workflow = new ModuleWorkflow(this.moduleId, this.workflowStates, options.initialState || "draft");
      this.audit = new ModuleAuditTrail(this.moduleId, this.apiBase);
      this.analytics = new ModuleAnalytics(this.moduleId);
      this.notifications = new ModuleNotifications(this.moduleId);
      this.archive = new ModuleArchive(this.moduleId, this.apiBase);
      this.container = null;
      this._monitor = null;
    }

    async loadConfig() {
      try {
        const data = await apiFetch(`${this.apiBase}/active${instQuery()}`);
        if (data.workflow_state) this.workflow.state = data.workflow_state;
        return data;
      } catch (_) {
        return {};
      }
    }

    restoreUIState() {
      const key = `imis_mod_ui_${this.moduleId}_${ctx().institution_id || "all"}`;
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : {};
      } catch (_) {
        return {};
      }
    }

    saveUIState(state) {
      const key = `imis_mod_ui_${this.moduleId}_${ctx().institution_id || "all"}`;
      try { localStorage.setItem(key, JSON.stringify(state)); } catch (_) { /* noop */ }
    }

    async fetchData() {
      return {};
    }

    buildDedicatedHTML() {
      return `<p class="small-note">Dedicated workspace not implemented for ${esc(this.moduleId)}.</p>`;
    }

    bindEvents() {
      this.container?.querySelector("[data-foundation-refresh]")?.addEventListener("click", () => void this.init());
    }

    startWorkflowMonitor() {
      if (this._monitor) clearInterval(this._monitor);
      this._monitor = setInterval(() => {
        if (!this.container?.isConnected) return;
        const el = this.container.querySelector("[data-wf-state]");
        if (el) el.textContent = this.workflow.state;
      }, this.workflow.monitorIntervalMs);
    }

    async init(container) {
      this.container = container || this.container;
      if (!this.container) return;
      await this.loadConfig();
      const ui = this.restoreUIState();
      const data = await this.fetchData();
      this.container.innerHTML = this.buildDedicatedHTML(data, ui);
      this.bindEvents();
      this.startWorkflowMonitor();
      await this.audit.log("WORKSPACE_LOADED", { label: this.label });
    }

    static mount(container, WorkspaceClass, options = {}) {
      if (!container || !WorkspaceClass) return null;
      const instance = new WorkspaceClass(options);
      const pack = options.preload ? options.preload() : null;
      if (pack && typeof pack.then === "function") {
        pack.then(() => instance.init(container));
      } else {
        void instance.init(container);
      }
      return instance;
    }
  }

  global.IMIS_EXAM_MODULE_FOUNDATION = {
    REV,
    ImisModuleFoundation,
    ModuleWorkflow,
    ModuleAuditTrail,
    ModuleAnalytics,
    ModuleNotifications,
    ModuleArchive,
    apiFetch,
    instQuery,
    esc,
    escAttr
  };
})(typeof window !== "undefined" ? window : globalThis);
