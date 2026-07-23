/**
 * IMIS Governance Engine — dedicated BoM, Policy, Compliance, Risk workspaces (rev253).
 */
(function (global) {
  const REV = "rev253";

  const WORKSPACES = {
    bom: {
      key: "bom",
      label: "Board of Management",
      icon: "fa-users-gear",
      collections: ["meetings", "resolutions", "attendance"],
      apiBase: "/api/governance/bom"
    },
    policy: {
      key: "policy",
      label: "Policy Management",
      icon: "fa-file-contract",
      collections: ["policies"],
      apiBase: "/api/governance/policy"
    },
    compliance: {
      key: "compliance",
      label: "Compliance Centre",
      icon: "fa-shield-halved",
      collections: ["scores", "violations", "remediation"],
      apiBase: "/api/governance/compliance"
    },
    risk: {
      key: "risk",
      label: "Risk Register",
      icon: "fa-triangle-exclamation",
      collections: ["register", "assessments", "heatmap"],
      apiBase: "/api/governance/risk"
    }
  };

  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function instQuery() {
    const id = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
    return id ? `?institution_id=${id}` : "";
  }

  function token() {
    return String(localStorage.getItem("token") || "").trim();
  }

  async function apiFetch(path, opts = {}) {
    const res = await fetch(path, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        ...(token() ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {})
      }
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.statusText);
    }
    return res.json();
  }

  function itemRow(item, ws, collection) {
    const states = (item.status || "Draft");
    return `<tr data-gov-id="${escAttr(item.id)}">
      <td>${esc(item.title || item.id)}</td>
      <td><span class="dash-intel-chip">${esc(states)}</span></td>
      <td>${esc(item.updated_at || item.created_at || "—")}</td>
      <td>
        <button type="button" class="ax-btn ax-btn--view ax-btn--xs" data-gov-transition="${escAttr(ws.key)}" data-gov-collection="${escAttr(collection)}" data-gov-record="${escAttr(item.id)}" data-gov-next="Approved">Advance</button>
      </td>
    </tr>`;
  }

  async function loadCollection(ws, collection) {
    return apiFetch(`${ws.apiBase}/${collection}${instQuery()}`);
  }

  function renderWorkspaceShell(ws, datasets = {}) {
    const tabs = ws.collections.map((c, i) =>
      `<button type="button" class="ax-btn ax-btn--view ax-btn--sm ${i === 0 ? "is-active" : ""}" data-gov-tab="${escAttr(c)}">${esc(c.replace(/_/g, " "))}</button>`
    ).join("");
    const panels = ws.collections.map((c, i) => {
      const data = datasets[c] || { items: [] };
      const rows = (data.items || []).map((it) => itemRow(it, ws, c)).join("");
      return `<div class="gov-workspace-panel" data-gov-panel="${escAttr(c)}" ${i ? "hidden" : ""}>
        <div class="gov-workspace-toolbar">
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-gov-create="${escAttr(ws.key)}" data-gov-collection="${escAttr(c)}">New ${esc(c.replace(/_/g, " "))}</button>
        </div>
        <table class="gov-workspace-table">
          <thead><tr><th>Title</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="4">No records yet.</td></tr>'}</tbody>
        </table>
      </div>`;
    }).join("");
    return `<div class="gov-workspace gov-workspace--${escAttr(ws.key)}" data-gov-workspace="${escAttr(ws.key)}">
      <header class="gov-workspace__head">
        <h3><i class="fa-solid ${escAttr(ws.icon)}" aria-hidden="true"></i> ${esc(ws.label)}</h3>
        <span class="dash-intel-chip dash-intel-chip--live">${esc(REV)}</span>
      </header>
      <nav class="gov-workspace__tabs">${tabs}</nav>
      ${panels}
    </div>`;
  }

  async function render(host, workspaceKey) {
    const ws = WORKSPACES[workspaceKey];
    if (!host || !ws) return;
    host.innerHTML = `<p class="dash-intel-empty">Loading ${esc(ws.label)}…</p>`;
    const datasets = {};
    await Promise.all(
      ws.collections.map(async (c) => {
        try { datasets[c] = await loadCollection(ws, c); } catch (_) { datasets[c] = { items: [] }; }
      })
    );
    host.innerHTML = renderWorkspaceShell(ws, datasets);
    wire(host, ws);
  }

  function wire(host, ws) {
    host.querySelectorAll("[data-gov-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.getAttribute("data-gov-tab");
        host.querySelectorAll("[data-gov-tab]").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        host.querySelectorAll("[data-gov-panel]").forEach((p) => {
          p.hidden = p.getAttribute("data-gov-panel") !== tab;
        });
      });
    });
    host.querySelectorAll("[data-gov-create]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const collection = btn.getAttribute("data-gov-collection");
        const title = window.prompt(`Title for new ${collection}?`);
        if (!title) return;
        try {
          await apiFetch(`${ws.apiBase}/${collection}${instQuery()}`, {
            method: "POST",
            body: JSON.stringify({ title })
          });
          await render(host, ws.key);
        } catch (e) {
          alert(e.message || "Create failed");
        }
      });
    });
    host.querySelectorAll("[data-gov-transition]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const collection = btn.getAttribute("data-gov-collection");
        const recordId = btn.getAttribute("data-gov-record");
        const next = btn.getAttribute("data-gov-next") || "Approved";
        try {
          await apiFetch(`${ws.apiBase}/${collection}/${recordId}/transition${instQuery()}`, {
            method: "POST",
            body: JSON.stringify({ to: next })
          });
          await render(host, ws.key);
        } catch (e) {
          alert(e.message || "Transition failed");
        }
      });
    });
  }

  function registerInModuleRegistry() {
    const reg = global.IMIS_PHASE4_HUBS || global.IMIS_MODULE_REGISTRY;
    if (!reg || typeof reg.register !== "function") {
      global.IMIS_GOVERNANCE_REGISTRY = Object.values(WORKSPACES);
      return;
    }
    Object.values(WORKSPACES).forEach((ws) => {
      reg.register({
        id: `governance-${ws.key}`,
        label: ws.label,
        icon: ws.icon,
        group: "Governance",
        render: (host) => render(host, ws.key)
      });
    });
  }

  global.IMIS_GOVERNANCE_ENGINE = {
    REV,
    version: REV,
    WORKSPACES,
    render,
    registerInModuleRegistry,
    apiFetch
  };

  registerInModuleRegistry();
})(typeof window !== "undefined" ? window : globalThis);
