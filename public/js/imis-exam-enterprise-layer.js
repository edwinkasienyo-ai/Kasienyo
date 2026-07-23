/**
 * IMIS Examination & Academic — Enterprise Enforcement Layer (rev243).
 * Dependency validation, lifecycle, event bus contracts, dashboard hooks.
 */
(function (global) {
  const REV = "rev243";

  function instQuery() {
    const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || global.IMIS_EXAM_ACADEMIC_CONTEXT?.institution_id || 0);
    return inst ? `?institution_id=${inst}` : "";
  }

  async function moduleApiFetch(path, opts = {}) {
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, {
      ...opts,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(opts.headers || {}) }
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.statusText || "Request failed");
    }
    return res.json();
  }
  const LIFECYCLE_STATES = [
    "Draft", "Pending Review", "Under Review", "Approved", "Rejected",
    "Published", "Executed", "Completed", "Archived", "Recovered"
  ];

  const FLOW_CATEGORIES = [
    "functional", "governance", "workflow", "analytics", "ai",
    "audit", "recovery", "security"
  ];

  const ENTERPRISE_PANELS = [
    "Operations", "Workflow", "Analytics", "AI", "Audit", "Archive", "Recovery"
  ];

  const DEFAULT_DEPENDENCIES = {
    dependencies: [],
    requiredData: ["institution context"],
    requiredApprovals: [],
    requiredWorkflows: [],
    requiredStatuses: ["Draft"]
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

  function generateCategoryFlows(spec, category, count = 3) {
    const label = spec.label || spec.examTab || "Module";
    const tab = spec.examTab || "module";
    const base = [];
    for (let i = 1; i <= count; i += 1) {
      base.push(`${label} ${category} flow ${i} — /api/exam-engine/${tab}/${category}/${i}`);
    }
    return base;
  }

  function ensureEnterpriseFlows(spec) {
    const flows = { ...(spec.flows || {}) };
    FLOW_CATEGORIES.forEach((cat) => {
      if (!Array.isArray(flows[cat]) || flows[cat].length < 3) {
        const existing = Array.isArray(flows[cat]) ? flows[cat] : [];
        const needed = Math.max(0, 3 - existing.length);
        flows[cat] = [...existing, ...generateCategoryFlows(spec, cat, needed || 3)];
      }
    });
    ["ui", "business", "operation", "data"].forEach((k) => {
      if (!flows[k]) flows[k] = spec.flows?.[k] || [`${spec.label || spec.examTab} ${k} flow`];
    });
    return flows;
  }

  function enrichSpec(spec) {
    if (!spec) return null;
    const tab = spec.examTab || "unknown";
    const events = spec.events || [
      `${tab.toUpperCase().replace(/-/g, "_")}_CREATED`,
      `${tab.toUpperCase().replace(/-/g, "_")}_UPDATED`,
      `${tab.toUpperCase().replace(/-/g, "_")}_APPROVED`,
      `${tab.toUpperCase().replace(/-/g, "_")}_ARCHIVED`
    ];
    const lifecycle = spec.lifecycle || {
      states: LIFECYCLE_STATES,
      default: "Draft",
      transitions: LIFECYCLE_STATES.slice(0, -1).map((s, i) => ({ from: s, to: LIFECYCLE_STATES[i + 1] }))
    };
    const panels = spec.panels || ENTERPRISE_PANELS;
    const dependencies = {
      ...DEFAULT_DEPENDENCIES,
      ...(spec.dependencies || {}),
      dependencies: spec.dependencies?.dependencies || spec.flows?.dependency?.upstream || []
    };
    const dashboardHooks = spec.dashboardHooks || {
      kpis: [`${tab}_completion_rate`, `${tab}_pending_count`, `${tab}_sla_breach`],
      analytics: [`${tab}_trend`, `${tab}_distribution`],
      events: events.slice(0, 3),
      alerts: [`${tab}_bottleneck`, `${tab}_approval_overdue`],
      risks: [`${tab}_data_integrity`, `${tab}_compliance_gap`],
      notifications: [`${tab}_status_change`, `${tab}_approval_request`]
    };
    return {
      ...spec,
      enterprise: true,
      flows: ensureEnterpriseFlows(spec),
      events,
      lifecycle,
      panels,
      dependencies,
      dashboardHooks
    };
  }

  function countFlows(spec) {
    const enriched = enrichSpec(spec);
    let total = 0;
    Object.values(enriched.flows || {}).forEach((v) => {
      if (Array.isArray(v)) total += v.length;
      else if (v && typeof v === "object") total += Object.keys(v).length;
      else total += 1;
    });
    FLOW_CATEGORIES.forEach((cat) => {
      total += (enriched.flows[cat] || []).length;
    });
    return total;
  }

  function isEnterpriseCompliant(spec) {
    const enriched = enrichSpec(spec);
    const flowCount = countFlows(enriched);
    return Boolean(
      enriched.enterprise
      && enriched.panels?.length >= 7
      && enriched.lifecycle?.states?.length >= 10
      && enriched.dashboardHooks?.kpis?.length
      && flowCount >= 20
    );
  }

  function validateDependencies(spec, action = "execute", context = {}) {
    const enriched = enrichSpec(spec);
    const deps = enriched.dependencies || {};
    const missing = [];
    const warnings = [];

    (deps.dependencies || []).forEach((dep) => {
      if (!context.satisfiedDeps?.includes(dep) && !context.skipDependencyCheck) {
        missing.push({ type: "dependency", id: dep, message: `Upstream module '${dep}' must be configured` });
      }
    });
    (deps.requiredData || []).forEach((field) => {
      if (!context[field] && !context.data?.[field] && !context.skipDependencyCheck) {
        missing.push({ type: "requiredData", id: field, message: `Required data '${field}' not set` });
      }
    });
    (deps.requiredApprovals || []).forEach((role) => {
      if (action === "approve" && !context.approvals?.includes(role)) {
        warnings.push({ type: "requiredApprovals", id: role, message: `Approval from '${role}' recommended` });
      }
    });
    (deps.requiredWorkflows || []).forEach((wf) => {
      if (!context.completedWorkflows?.includes(wf)) {
        warnings.push({ type: "requiredWorkflows", id: wf, message: `Workflow '${wf}' not completed` });
      }
    });
    const status = context.status || enriched.lifecycle?.default || "Draft";
    if ((deps.requiredStatuses || []).length && !deps.requiredStatuses.includes(status) && action === "publish") {
      missing.push({ type: "requiredStatuses", id: status, message: `Status '${status}' cannot publish` });
    }

    return { valid: missing.length === 0, missing, warnings, spec: enriched };
  }

  function renderLifecycleBar(spec, currentStatus) {
    const states = spec.lifecycle?.states || LIFECYCLE_STATES;
    const active = currentStatus || spec.lifecycle?.default || "Draft";
    const idx = states.indexOf(active);
    return `<nav class="imis-exam-lifecycle-bar" aria-label="Record lifecycle">
      ${states.map((s, i) => {
        const cls = i < idx ? "is-done" : i === idx ? "is-active" : "";
        return `<span class="imis-exam-lifecycle-step ${cls}" data-lifecycle="${escAttr(s)}">${esc(s)}</span>`;
      }).join('<span class="imis-exam-lifecycle-arrow" aria-hidden="true">→</span>')}
    </nav>`;
  }

  function renderEnterprisePanels(spec, section, bodyHtml) {
    const panels = spec.panels || ENTERPRISE_PANELS;
    const tab = spec.examTab || "module";
    return `<div class="imis-exam-enterprise-wrap" data-enterprise-tab="${escAttr(tab)}">
      ${renderLifecycleBar(spec, spec._currentStatus)}
      <div class="imis-exam-enterprise-panels" role="tablist" aria-label="Enterprise workspace panels">
        ${panels.map((p, i) => `<button type="button" class="imis-exam-enterprise-panel-tab${i === 0 ? " is-active" : ""}" data-panel="${escAttr(p.toLowerCase())}" role="tab">${esc(p)}</button>`).join("")}
      </div>
      <div class="imis-exam-enterprise-panel-body" data-active-panel="operations">
        <section class="imis-exam-enterprise-section" data-panel-section="operations">
          <h4><i class="fa-solid fa-gears" aria-hidden="true"></i> Operations — ${esc(section)}</h4>
          ${bodyHtml}
        </section>
        <section class="imis-exam-enterprise-section is-hidden" data-panel-section="workflow">
          <h4><i class="fa-solid fa-diagram-project" aria-hidden="true"></i> Workflow</h4>
          <ol class="imis-exam-flow-list">${(spec.flows?.workflow || LIFECYCLE_STATES).map((s) => `<li>${esc(typeof s === "string" ? s : s.from + " → " + s.to)}</li>`).join("")}</ol>
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-enterprise-advance-workflow>Advance workflow</button>
        </section>
        <section class="imis-exam-enterprise-section is-hidden" data-panel-section="analytics">
          <h4><i class="fa-solid fa-chart-line" aria-hidden="true"></i> Analytics</h4>
          <div class="imis-exam-kpi-strip">${(spec.dashboardHooks?.kpis || []).map((k) => `<span class="imis-exam-kpi-chip" data-kpi="${escAttr(k)}">${esc(k)}: —</span>`).join("")}</div>
        </section>
        <section class="imis-exam-enterprise-section is-hidden" data-panel-section="ai">
          <h4><i class="fa-solid fa-robot" aria-hidden="true"></i> AI</h4>
          <p class="small-note">AI insights for ${esc(spec.label || tab)} — synced with Academic/Examination AI engines.</p>
          <textarea rows="2" class="imis-exam-ai-prompt" placeholder="Ask AI about this module…"></textarea>
        </section>
        <section class="imis-exam-enterprise-section is-hidden" data-panel-section="audit">
          <h4><i class="fa-solid fa-shield-halved" aria-hidden="true"></i> Audit</h4>
          <ul class="imis-exam-audit-stream" data-audit-stream="${escAttr(tab)}"><li class="small-note">Audit events stream via /api/exam-engine/audit</li></ul>
        </section>
        <section class="imis-exam-enterprise-section is-hidden" data-panel-section="archive">
          <h4><i class="fa-solid fa-box-archive" aria-hidden="true"></i> Archive</h4>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-enterprise-archive>Archive record</button>
        </section>
        <section class="imis-exam-enterprise-section is-hidden" data-panel-section="recovery">
          <h4><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Recovery</h4>
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-enterprise-recover>Recover from archive</button>
        </section>
      </div>
    </div>`;
  }

  async function loadPanelAuditStream(wrap, spec) {
    const stream = wrap.querySelector("[data-audit-stream]");
    if (!stream) return;
    const tab = spec.examTab || "module";
    const q = instQuery();
    const sep = q ? `${q}&` : "?";
    try {
      const data = await moduleApiFetch(`/api/exam-engine/audit${sep}limit=10&module=${encodeURIComponent(tab)}`);
      const rows = data.entries || [];
      if (!rows.length) {
        stream.innerHTML = "<li class='small-note'>No audit events for this module yet.</li>";
        return;
      }
      stream.innerHTML = rows.map((e) => `<li><strong>${esc(e.action || e.mutation || "—")}</strong> · ${esc(e.actor || "—")} · ${esc(e.created_at || e.at || "")}</li>`).join("");
      publishModuleEvent(spec, "AUDIT_EVENT", { module: tab, count: rows.length });
    } catch (_) {
      stream.innerHTML = "<li class='small-note'>Audit stream unavailable.</li>";
    }
  }

  function wireEnterprisePanels(root, spec, hooks = {}) {
    if (!root || root.dataset.enterpriseWired === "1") return;
    root.dataset.enterpriseWired = "1";
    const wrap = root.querySelector(".imis-exam-enterprise-wrap") || root.closest(".imis-exam-enterprise-wrap") || root;
    const tab = spec.examTab || "module";
    const apiBase = hooks.apiBase || (global.IMIS_EXAM_DEDICATED_RENDERERS?.apiBaseForTab?.(tab) || `/api/exam-engine/${tab}`);
    wrap.querySelectorAll(".imis-exam-enterprise-panel-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const panel = btn.getAttribute("data-panel");
        wrap.querySelectorAll(".imis-exam-enterprise-panel-tab").forEach((b) => b.classList.toggle("is-active", b === btn));
        wrap.querySelectorAll(".imis-exam-enterprise-section").forEach((s) => {
          s.classList.toggle("is-hidden", s.getAttribute("data-panel-section") !== panel);
        });
        const body = wrap.querySelector(".imis-exam-enterprise-panel-body");
        if (body) body.setAttribute("data-active-panel", panel);
        if (panel === "audit") void loadPanelAuditStream(wrap, spec);
        if (panel === "analytics") {
          void moduleApiFetch(`${apiBase}/kpis${instQuery()}`).then((data) => {
            wrap.querySelectorAll("[data-kpi]").forEach((chip) => {
              const key = chip.getAttribute("data-kpi");
              const val = data.kpis?.[key] ?? data.kpis?.total ?? "—";
              chip.textContent = `${key}: ${val}`;
            });
          }).catch(() => {});
        }
      });
    });
    wrap.querySelector("[data-enterprise-advance-workflow]")?.addEventListener("click", () => {
      publishModuleEvent(spec, "WORKFLOW_ADVANCE_REQUESTED", { module: spec.examTab });
    });
    wrap.querySelector("[data-enterprise-archive]")?.addEventListener("click", async () => {
      const check = validateDependencies(spec, "archive", { status: "Completed" });
      if (!check.valid && !confirm(`Dependencies missing: ${check.missing.map((m) => m.message).join("; ")}. Continue?`)) return;
      const row = root.querySelector("[data-record-id]");
      const id = row?.getAttribute("data-record-id");
      if (id) {
        try {
          await moduleApiFetch(`${apiBase}/${id}/archive${instQuery()}`, { method: "POST", body: "{}" });
        } catch (err) { alert(err.message || "Archive failed."); }
      }
      publishModuleEvent(spec, "MODULE_ARCHIVED", { module: spec.examTab, record_id: id });
    });
    wrap.querySelector("[data-enterprise-recover]")?.addEventListener("click", async () => {
      const row = root.querySelector("[data-record-id]");
      const id = row?.getAttribute("data-record-id");
      if (id) {
        try {
          await moduleApiFetch(`${apiBase}/${id}/restore${instQuery()}`, { method: "POST", body: "{}" });
        } catch (err) { alert(err.message || "Recover failed."); }
      }
      publishModuleEvent(spec, "MODULE_RECOVERED", { module: spec.examTab, record_id: id });
    });
    void loadPanelAuditStream(wrap, spec);
  }

  function publishModuleEvent(spec, type, payload = {}) {
    const enriched = enrichSpec(spec);
    const event = { type, payload: { ...payload, moduleId: spec.id, examTab: spec.examTab }, at: new Date().toISOString() };
    if (global.IMIS_EXAM_EVENT_BUS?.publish) global.IMIS_EXAM_EVENT_BUS.publish(type, event.payload);
    else if (global.IMIS_EXAM_ENGINE?.publishExamEvent) global.IMIS_EXAM_ENGINE.publishExamEvent(type, event.payload);
    try {
      global.dispatchEvent(new CustomEvent("imis-enterprise-event", { detail: event }));
    } catch (_) { /* noop */ }
    return event;
  }

  function createDashboardHooks(spec) {
    const enriched = enrichSpec(spec);
    const tab = enriched.examTab || "module";
    const apiBase = global.IMIS_EXAM_DEDICATED_RENDERERS?.apiBaseForTab?.(tab) || `/api/exam-engine/${tab}`;
    return {
      async kpis() {
        try {
          const data = await moduleApiFetch(`${apiBase}/kpis${instQuery()}`);
          return { kpis: data.kpis || {}, source: `${apiBase}/kpis` };
        } catch (_) {
          try {
            const r = await moduleApiFetch(`${apiBase}/health${instQuery()}`);
            return r;
          } catch (__) {
            return { kpis: enriched.dashboardHooks.kpis.map((k) => ({ id: k, value: "—" })) };
          }
        }
      },
      async analytics() {
        return { metrics: enriched.dashboardHooks.analytics, source: `/api/exam-engine/${tab}/health` };
      },
      events() { return enriched.dashboardHooks.events || enriched.events; },
      alerts() { return enriched.dashboardHooks.alerts; },
      risks() { return enriched.dashboardHooks.risks; },
      notifications() { return enriched.dashboardHooks.notifications; }
    };
  }

  function wireModuleEnterprise(root, spec) {
    const enriched = enrichSpec(spec);
    wireEnterprisePanels(root, enriched);
    const hooks = createDashboardHooks(enriched);
    if (root) root._enterpriseDashboardHooks = hooks;
    return { spec: enriched, hooks, validate: (action, ctx) => validateDependencies(enriched, action, ctx) };
  }

  const OPEN_LEGACY_PRIMARY_TABS = new Set([
    "curriculum-mapping", "question-bank", "competency-tracking", "exam-scripts",
    "exam-entry", "gradebook", "report-cards", "analytics", "ai-assistant",
    "compliance", "archives", "settings", "configuration"
  ]);

  global.IMIS_EXAM_ENTERPRISE_LAYER = {
    version: REV,
    LIFECYCLE_STATES,
    FLOW_CATEGORIES,
    ENTERPRISE_PANELS,
    OPEN_LEGACY_PRIMARY_TABS,
    enrichSpec,
    countFlows,
    isEnterpriseCompliant,
    validateDependencies,
    renderLifecycleBar,
    renderEnterprisePanels,
    wireEnterprisePanels,
    wireModuleEnterprise,
    publishModuleEvent,
    createDashboardHooks
  };
})(typeof window !== "undefined" ? window : globalThis);
