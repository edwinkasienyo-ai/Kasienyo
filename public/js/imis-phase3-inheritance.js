/**
 * IMIS Phase 3 — Per-module inheritance (KPI strip, quick actions, AI slot, table toolbar).
 * Spec: IMIS-MASTER-DASHBOARD-LAYOUT-SPEC.md §18
 */
(function (global) {
  const PRIORITY_MODULES = new Set(["admission", "finance-fee-status", "enterprise-security"]);

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function escAttr(text) {
    return String(text ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;");
  }

  async function apiGet(path) {
    if (typeof request === "function") return request(path);
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  function renderModuleSectionHeader(title, subtitle) {
    return `<header class="imis-module-section">
      <h3 class="imis-module-section__title">${esc(title || "Module")}</h3>
      ${subtitle ? `<p class="imis-module-section__sub">${esc(subtitle)}</p>` : ""}
    </header>`;
  }

  function renderModuleKpiStrip(cards = []) {
    const items = Array.isArray(cards) ? cards.filter(Boolean) : [];
    if (!items.length) return "";
    return `<div class="imis-module-kpi-strip" role="list">
      ${items
        .map(
          (c) => `<article class="imis-module-kpi imis-module-kpi--${escAttr(c.tone || "cyan")}" role="listitem">
            <span class="imis-module-kpi__label">${esc(c.label || c.title || "Metric")}</span>
            <strong class="imis-module-kpi__value">${esc(String(c.value ?? "—"))}</strong>
            ${c.sub ? `<span class="imis-module-kpi__sub">${esc(c.sub)}</span>` : ""}
          </article>`
        )
        .join("")}
    </div>`;
  }

  function renderModuleQuickActions(actions = []) {
    const items = Array.isArray(actions) ? actions.filter(Boolean) : [];
    if (!items.length) return "";
    return `<div class="imis-module-quick-actions imis-toolbar-row" role="toolbar" aria-label="Module quick actions" data-keep-button-style="1">
      ${items
        .map((a, i) => {
          const opts = a.options ? escAttr(JSON.stringify(a.options)) : "";
          return `<button type="button" class="imis-module-quick-actions__btn ax-btn ax-btn--sm" data-keep-button-style="1"
            data-imis-qa-module="${escAttr(a.module || "")}"
            ${opts ? `data-imis-qa-options="${opts}"` : ""}
            title="${escAttr(a.label || "Action")}">
            ${a.icon ? `<i class="fa-solid ${escAttr(a.icon)}" aria-hidden="true"></i>` : ""}
            <span>${esc(a.label || "Action")}</span>
          </button>`;
        })
        .join("")}
    </div>`;
  }

  function renderModuleAiInsightSlot(hint) {
    const text =
      hint ||
      "AI insights for this module appear here. Use the right-panel AI Copilot for context-aware assistance.";
    return `<aside class="imis-module-ai-slot" aria-label="AI insights">
      <div class="imis-module-ai-slot__head"><i class="fa-solid fa-robot" aria-hidden="true"></i> AI insight</div>
      <p class="imis-module-ai-slot__hint">${esc(text)}</p>
      <button type="button" class="imis-module-ai-slot__cta ax-btn ax-btn--sm ax-btn--view" data-imis-open-ai-panel>Open AI Copilot</button>
    </aside>`;
  }

  function wireQuickActions(root) {
    root?.querySelectorAll("[data-imis-qa-module]").forEach((btn) => {
      if (btn.dataset.imisQaWired === "1") return;
      btn.dataset.imisQaWired = "1";
      btn.addEventListener("click", () => {
        const mod = btn.getAttribute("data-imis-qa-module");
        let opts = {};
        try {
          opts = JSON.parse(btn.getAttribute("data-imis-qa-options") || "{}");
        } catch (_) {
          opts = {};
        }
        if (mod && typeof global.openModule === "function") global.openModule(mod, opts);
      });
    });
    root?.querySelectorAll("[data-imis-open-ai-panel]").forEach((btn) => {
      if (btn.dataset.imisAiWired === "1") return;
      btn.dataset.imisAiWired = "1";
      btn.addEventListener("click", () => {
        if (typeof global.IMIS_PHASE1?.setRightPanelOpen === "function") {
          global.IMIS_PHASE1.setRightPanelOpen(true);
          global.IMIS_PHASE1.activateRightTab("ai");
        }
      });
    });
  }

  function filterTableRows(table, query) {
    const q = String(query || "")
      .trim()
      .toLowerCase();
    table.querySelectorAll("tbody tr").forEach((row) => {
      const text = String(row.textContent || "").toLowerCase();
      row.hidden = q ? !text.includes(q) : false;
    });
  }

  function exportTableCsv(table) {
    const rows = [];
    table.querySelectorAll("tr").forEach((tr) => {
      if (tr.hidden) return;
      const cells = Array.from(tr.querySelectorAll("th, td")).map((c) =>
        `"${String(c.textContent || "").replace(/"/g, '""').trim()}"`
      );
      if (cells.length) rows.push(cells.join(","));
    });
    if (!rows.length) return;
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `imis-export-${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function wireModuleTableStandard(root) {
    if (!root) return;
    if (typeof global.ensureEnterpriseActionsCss === "function") global.ensureEnterpriseActionsCss();
    root.querySelectorAll(".dashboard-table-wrap, .imis-module-table-host").forEach((wrap) => {
      const table = wrap.querySelector("table");
      if (!table || wrap.querySelector(".imis-module-table-toolbar")) return;
      const toolbar = document.createElement("div");
      toolbar.className = "imis-module-table-toolbar imis-toolbar-row";
      toolbar.setAttribute("data-keep-button-style", "1");
      const searchId = `imis-tbl-search-${Math.random().toString(36).slice(2, 8)}`;
      toolbar.innerHTML = `
        <label class="imis-module-table-toolbar__search">
          <input type="search" id="${searchId}" class="imis-module-table-toolbar__input" placeholder="Search rows…" aria-label="Search table rows" />
        </label>
        ${
          typeof global.buildEnterpriseActionBar === "function"
            ? global.buildEnterpriseActionBar(
                [
                  { action: "refresh", id: "", title: "Refresh table view" },
                  { action: "copy", title: "Export CSV" },
                  { action: "print", title: "Print" }
                ],
                { imisTableBar: "1" }
              )
            : `<button type="button" class="ax-btn ax-btn--refresh ax-btn--sm" data-imis-tbl-refresh>Refresh</button>
               <button type="button" class="ax-btn ax-btn--download ax-btn--sm" data-imis-tbl-export>CSV</button>
               <button type="button" class="ax-btn ax-btn--print ax-btn--sm" data-imis-tbl-print>Print</button>`
        }`;
      wrap.insertBefore(toolbar, wrap.firstChild);
      const searchInput = toolbar.querySelector("input[type=search]");
      searchInput?.addEventListener("input", () => filterTableRows(table, searchInput.value));
      toolbar.querySelector('[data-ea-action="copy"]')?.addEventListener("click", () => exportTableCsv(table));
      toolbar.querySelector('[data-ea-action="print"]')?.addEventListener("click", () => window.print());
      toolbar.querySelector('[data-ea-action="refresh"]')?.addEventListener("click", () => {
        filterTableRows(table, searchInput?.value || "");
      });
      toolbar.querySelector("[data-imis-tbl-export]")?.addEventListener("click", () => exportTableCsv(table));
      toolbar.querySelector("[data-imis-tbl-print]")?.addEventListener("click", () => window.print());
      toolbar.querySelector("[data-imis-tbl-refresh]")?.addEventListener("click", () => {
        filterTableRows(table, searchInput?.value || "");
      });
    });
  }

  function moduleDescriptions(moduleId) {
    if (typeof MODULE_DESCRIPTIONS === "object" && MODULE_DESCRIPTIONS[moduleId]) {
      return MODULE_DESCRIPTIONS[moduleId];
    }
    return "Module workspace — KPI strip, quick actions, and tables inherit IMIS layout standards.";
  }

  async function fetchAdmissionKpis() {
    const cards = [];
    const stats = global.dashboardSummaryCache?.data?.stats || {};
    const total = Number(stats.totalLearners || 0);
    if (total) {
      cards.push({ tone: "cyan", label: "Registered learners", value: total, sub: "Institution scope" });
    }
    try {
      const alerts = await apiGet("/api/dashboard/pending-alerts");
      const pending = Number(alerts?.pending_online_admission_requests || 0);
      cards.unshift({
        tone: pending > 0 ? "amber" : "green",
        label: "Pending requests",
        value: pending,
        sub: pending > 0 ? "Review in Admission Centre" : "No pending online requests"
      });
    } catch (_) {
      /* optional */
    }
    try {
      const rows = await apiGet("/api/admission/learners?limit=500");
      const list = Array.isArray(rows) ? rows : Array.isArray(rows?.rows) ? rows.rows : [];
      const approved = list.filter((r) => {
        const s = String(r.status || r.admission_status || "active").toLowerCase();
        return !["pending", "rejected", "withdrawn"].includes(s);
      }).length;
      if (approved || list.length) {
        cards.push({
          tone: "green",
          label: "Approved / active",
          value: approved || list.length,
          sub: `Of ${list.length} loaded records`
        });
      }
    } catch (_) {
      /* optional */
    }
    return cards;
  }

  async function fetchFinanceKpis() {
    const cards = [];
    const year = new Date().getFullYear();
    try {
      const data = await apiGet(`/api/finance/fee-status?year=${year}`);
      const list = Array.isArray(data?.balance) ? data.balance : [];
      if (list.length) {
        let required = 0;
        let paid = 0;
        let balance = 0;
        list.forEach((r) => {
          required += Number(r.required || 0);
          paid += Number(r.paid || 0);
          balance += Number(r.balance || 0);
        });
        cards.push(
          { tone: "cyan", label: "Learners billed", value: list.length, sub: `Year ${year}` },
          { tone: "green", label: "Collected", value: paid.toFixed(0), sub: `Required ${required.toFixed(0)}` },
          {
            tone: balance > 0 ? "amber" : "green",
            label: "Outstanding",
            value: balance.toFixed(0),
            sub: balance > 0 ? "Fee defaulters may need follow-up" : "All balances cleared"
          }
        );
      }
    } catch (_) {
      /* optional */
    }
    if (!cards.length) {
      cards.push(
        { tone: "cyan", label: "Fee status", value: "—", sub: "Load fee status to populate KPIs" },
        { tone: "violet", label: "Payments", value: "—", sub: "Record payments under Finance → Payments" }
      );
    }
    return cards;
  }

  async function fetchSecurityKpis() {
    const cards = [];
    const overview = global.dashboardSummaryCache?.data?.enterpriseOverview || {};
    if (overview.totalUsers) {
      cards.push({ tone: "cyan", label: "System users", value: overview.totalUsers, sub: "All portal accounts" });
    }
    try {
      const ops = await apiGet("/api/system/ops/overview");
      const m = ops?.metrics || {};
      cards.push(
        {
          tone: "amber",
          label: "Failed logins (24h)",
          value: Number(m.failed_login_events_24h ?? 0),
          sub: "Threat detection proxy"
        },
        {
          tone: Number(m.open_security_incidents || 0) > 0 ? "amber" : "green",
          label: "Open incidents",
          value: Number(m.open_security_incidents ?? 0),
          sub: "Incident response queue"
        },
        {
          tone: "violet",
          label: "Active sessions",
          value: Number(m.active_sessions ?? m.queued_messages ?? 0),
          sub: "Session monitor proxy"
        }
      );
    } catch (_) {
      cards.push(
        { tone: "cyan", label: "Users", value: overview.totalUsers || "—", sub: "Security workspace" },
        { tone: "amber", label: "Alerts", value: "—", sub: "Open Session Monitoring for live data" }
      );
    }
    return cards;
  }

  function quickActionsFor(moduleId) {
    if (moduleId === "admission") {
      return [
        { label: "Register learner", module: "admission", options: { admissionFocus: "bio" }, icon: "fa-user-plus" },
        { label: "Admission centre", module: "admission-processing-centre", icon: "fa-building-columns" },
        { label: "Admission register", module: "admission", options: { admissionFocus: "register" }, icon: "fa-list" },
        { label: "Parent register", module: "admission", options: { admissionFocus: "parent-guardian" }, icon: "fa-people-roof" }
      ];
    }
    if (moduleId === "finance-fee-status") {
      return [
        { label: "Fee status", module: "finance-fee-status", icon: "fa-coins" },
        { label: "Record payment", module: "finance-fee-payments", icon: "fa-money-bill-wave" },
        { label: "Fee structure", module: "finance-fee-structure", icon: "fa-table-list" },
        { label: "Payroll", module: "finance-payroll", icon: "fa-file-invoice-dollar" }
      ];
    }
    if (moduleId === "enterprise-security") {
      return [
        { label: "Users directory", module: "system-users-directory", icon: "fa-users" },
        { label: "Access control", module: "system-access-control", icon: "fa-shield-halved" },
        { label: "Audit logs", module: "system-audit", icon: "fa-clipboard-list" },
        { label: "Session monitor (enterprise)", module: "system-ops-center", options: { securityFocus: "session", sessionScope: "enterprise" }, icon: "fa-desktop" },
        { label: "Session monitor (institution)", module: "system-ops-center", options: { securityFocus: "session", sessionScope: "institution" }, icon: "fa-desktop" },
        { label: "Incident response", module: "system-incident-response", icon: "fa-triangle-exclamation" }
      ];
    }
    return [];
  }

  function aiHintFor(moduleId) {
    const hints = {
      admission:
        "Predict enrollment peaks and flag incomplete learner profiles. Register learners, then review pending online requests in the Admission Centre.",
      "finance-fee-status":
        "AI can highlight fee defaulters and term collection trends. Load fee status, then drill into outstanding balances.",
      "enterprise-security":
        "Monitor failed logins, open incidents, and session anomalies. Use sub-modules for audit trails and access control."
    };
    return hints[moduleId] || null;
  }

  function resolveParentModule(moduleId) {
    const id = String(moduleId || "");
    if (PRIORITY_MODULES.has(id)) return id;
    if (id.startsWith("finance-")) return "finance-fee-status";
    if (id.startsWith("admission") || id === "parents-directory") return "admission";
    if (
      [
        "system-users-directory",
        "system-access-control",
        "system-audit",
        "system-ops-center",
        "system-incident-response",
        "system-credentials-reset"
      ].includes(id)
    ) {
      return "enterprise-security";
    }
    return null;
  }

  async function buildModuleHomeConfig(moduleId) {
    let kpiCards = [];
    if (moduleId === "admission") kpiCards = await fetchAdmissionKpis();
    else if (moduleId === "finance-fee-status") kpiCards = await fetchFinanceKpis();
    else if (moduleId === "enterprise-security") kpiCards = await fetchSecurityKpis();
    return {
      sectionTitle: null,
      sectionSubtitle: moduleDescriptions(moduleId),
      kpiCards,
      quickActions: quickActionsFor(moduleId),
      aiHint: aiHintFor(moduleId)
    };
  }

  function applyModuleHomeShell(formArea, moduleId, config = {}) {
    if (!formArea || !moduleId) return null;
    let shell = formArea.querySelector(`[data-imis-module-home="${moduleId}"]`);
    if (!shell) {
      shell = document.createElement("div");
      shell.className = "imis-module-home";
      shell.setAttribute("data-imis-module-home", moduleId);
      formArea.insertBefore(shell, formArea.firstChild);
    }
    const headerHtml = config.sectionTitle
      ? renderModuleSectionHeader(config.sectionTitle, config.sectionSubtitle)
      : "";
    shell.innerHTML =
      headerHtml +
      renderModuleKpiStrip(config.kpiCards || []) +
      renderModuleQuickActions(config.quickActions || []) +
      renderModuleAiInsightSlot(config.aiHint);
    wireQuickActions(shell);
    wireModuleTableStandard(formArea);
    return shell;
  }

  function stripSubmoduleChrome(formArea) {
    const area = formArea || document.getElementById("formArea");
    if (!area) return;
    area.querySelectorAll("[data-imis-module-home]").forEach((el) => el.remove());
    area.querySelectorAll(".imis-module-kpi-strip").forEach((el) => el.remove());
    area.querySelectorAll(".imis-module-quick-actions").forEach((el) => el.remove());
    area.querySelectorAll(".imis-module-ai-slot").forEach((el) => el.remove());
  }

  async function enhanceWorkspace(moduleId, formArea, options = {}) {
    stripSubmoduleChrome(formArea || document.getElementById("formArea"));
  }

  function installOpenModuleHook() {
    if (typeof global.openModule !== "function" || global.openModule.__imisPhase3Wrapped) return;
    const original = global.openModule;
    const wrapped = async function imisOpenModuleWrapped(targetModule, options = {}) {
      const result = await original.call(this, targetModule, options);
      setTimeout(() => {
        stripSubmoduleChrome(document.getElementById("formArea"));
      }, 0);
      return result;
    };
    wrapped.__imisPhase3Wrapped = true;
    global.openModule = wrapped;
  }

  function init() {
    document.body.classList.add("imis-phase3");
    installOpenModuleHook();
    global.IMIS_MODULE_INHERITANCE = {
      renderModuleKpiStrip,
      renderModuleQuickActions,
      renderModuleAiInsightSlot,
      renderModuleSectionHeader,
      wireModuleTableStandard,
      applyModuleHomeShell,
      enhanceWorkspace,
      stripSubmoduleChrome,
      resolveParentModule,
      PRIORITY_MODULES: Array.from(PRIORITY_MODULES)
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
  global.addEventListener("load", installOpenModuleHook, { once: true });
})(typeof window !== "undefined" ? window : globalThis);
