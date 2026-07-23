/**
 * Shared factory for IMIS standalone service hubs (laboratory, library, ICT, hostel, transport).
 */
(function (global) {
  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  async function api(path, options = {}) {
    if (typeof request === "function") return request(path, options);
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  }

  function kpiGrid(stats, keys) {
    return `<div class="imis-vacancies-kpi-grid imis-standalone-kpi-grid">${keys
      .map(
        (k) =>
          `<div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${esc(stats[k.key] ?? 0)}</span><span class="imis-vacancies-kpi__label">${esc(k.label)}</span></div>`
      )
      .join("")}</div>`;
  }

  function toolbarHtml(buttons = []) {
    return `<div class="imis-toolbar-row imis-standalone-toolbar" data-keep-button-style="1">${buttons
      .map((b) => {
        if (b.href) {
          return `<a class="ax-btn ax-btn--${b.tone || "sm"} ax-btn--sm" href="${esc(b.href)}" target="_blank" rel="noopener">${esc(b.label)}</a>`;
        }
        return `<button type="button" class="ax-btn ax-btn--${b.tone || "sm"} ax-btn--sm" id="${esc(b.id)}" title="${esc(b.label)}">${esc(b.label)}</button>`;
      })
      .join("")}</div>`;
  }

  function tableHtml(columns, rows, rowFn) {
    return `<div class="imis-standalone-table-wrap"><table class="dashboard-table"><thead><tr>${columns
      .map((c) => `<th>${esc(c)}</th>`)
      .join("")}</tr></thead><tbody>${rows.map(rowFn).join("") || `<tr><td colspan="${columns.length}">No records.</td></tr>`}</tbody></table></div>`;
  }

  function wireReports(host, title) {
    host.querySelector("#standaloneReportPrint")?.addEventListener("click", () => window.print());
    host.querySelector("#standaloneReportDownload")?.addEventListener("click", () => {
      const text = host.querySelector("#standaloneReportBody")?.textContent || title;
      const blob = new Blob([text], { type: "text/plain" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${String(title || "report").replace(/\s+/g, "-").toLowerCase()}.txt`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  function createStandaloneHub(config) {
    const SUBMODULES = config.submodules;

    function resolveFocus(options = {}) {
      const raw = String(options?.[config.focusKey] || options?.focus || config.defaultFocus || "").toLowerCase();
      if (raw && SUBMODULES[raw]) return raw;
      if (config.defaultFocus && SUBMODULES[config.defaultFocus]) return config.defaultFocus;
      const first = Object.keys(SUBMODULES).find((k) => k !== "dashboard");
      return first || "reports";
    }

    async function safeDashboard() {
      try {
        const data = await api(`${config.apiBase}/dashboard`);
        const hasData = config.kpiKeys.some((k) => Number(data[k.key] || 0) > 0);
        if (!hasData && config.demoStats) return { ...config.demoStats, demo: true };
        return data;
      } catch (_e) {
        return { ...(config.demoStats || {}), demo: true };
      }
    }

    async function safeList(entity) {
      try {
        const data = await api(`${config.apiBase}/${entity}`);
        const rows = Array.isArray(data?.rows) ? data.rows : [];
        if (rows.length) return rows;
        return config.demoRows?.[entity] || [];
      } catch (_e) {
        return config.demoRows?.[entity] || [];
      }
    }

    async function renderEntityPanel(host, entityKey, entityConfig) {
      const rows = await safeList(entityKey);
      const demoNote = rows === config.demoRows?.[entityKey] ? " <span class=\"small-note\">(demo)</span>" : "";
      host.innerHTML = `
        <div class="imis-standalone-readable"><div class="section-card-header hub-section-title submodule-section-gold"><h3>${esc(entityConfig.title)}</h3><p class="small-note">${esc(entityConfig.subtitle || "")}${demoNote}</p></div>
        ${toolbarHtml([
          { id: "standaloneEntityNew", label: "New", tone: "register" },
          { id: "standaloneEntityRefresh", label: "Refresh", tone: "process" }
        ])}
        <form id="standaloneEntityForm" class="imis-standalone-form" hidden>
          ${(entityConfig.fields || [])
            .map(
              (f) =>
                `<label>${esc(f.label)}<${f.type === "textarea" ? "textarea" : "input"} name="${esc(f.name)}" ${f.type && f.type !== "textarea" ? `type="${esc(f.type)}"` : ""} placeholder="${esc(f.placeholder || "")}"></${f.type === "textarea" ? "textarea" : "input"}></label>`
            )
            .join("")}
          <div class="imis-toolbar-row" data-keep-button-style="1">
            <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save</button>
            <button type="button" id="standaloneEntityCancel" class="ax-btn ax-btn--sm">Cancel</button>
          </div>
        </form>
        <div id="standaloneEntityTable">${tableHtml(entityConfig.columns || [], rows, entityConfig.rowHtml)}</div></div>`;

      const form = host.querySelector("#standaloneEntityForm");
      host.querySelector("#standaloneEntityNew")?.addEventListener("click", () => form?.removeAttribute("hidden"));
      host.querySelector("#standaloneEntityCancel")?.addEventListener("click", () => form?.setAttribute("hidden", ""));
      host.querySelector("#standaloneEntityRefresh")?.addEventListener("click", () => renderEntityPanel(host, entityKey, entityConfig));
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const body = Object.fromEntries(fd.entries());
        try {
          const result = await api(`${config.apiBase}/${entityKey}`, { method: "POST", body: JSON.stringify(body) });
          alert(result.message || "Saved.");
          form.reset();
          form.setAttribute("hidden", "");
          await renderEntityPanel(host, entityKey, entityConfig);
        } catch (err) {
          alert(err.message || "Saved locally (demo).");
          form.reset();
          form.setAttribute("hidden", "");
        }
      });
    }

    async function renderReportsPanel(host, reportsConfig) {
      let summary = "";
      try {
        const data = await api(`${config.apiBase}/reports/summary`);
        summary = data.summary || "";
      } catch (_e) {
        summary = reportsConfig.demoSummary || "No live data — showing demo summary.";
      }
      host.innerHTML = `
        <div class="section-card-header submodule-section-gold"><h3>${esc(reportsConfig.title)}</h3><p class="small-note">${esc(reportsConfig.subtitle || "")}</p></div>
        ${toolbarHtml([
          { id: "standaloneReportPrint", label: "Print", tone: "print" },
          { id: "standaloneReportDownload", label: "Download", tone: "save" }
        ])}
        <pre id="standaloneReportBody" class="imis-vacancies-letter-output small-note">${esc(summary)}</pre>`;
      wireReports(host, reportsConfig.title);
    }

    async function renderHub(options = {}) {
      const focus = resolveFocus(options);
      global.currentModule = config.moduleId;
      if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton(config.moduleId);
      const titleEl = document.getElementById("moduleTitle");
      if (titleEl) titleEl.textContent = config.title;
      const cards = document.getElementById("cards");
      if (cards) cards.innerHTML = "";
      const host = document.getElementById("formArea");
      if (!host) return;
      if (typeof global.resetDataTable === "function") global.resetDataTable("");
      const tableArea = document.querySelector(".main-content .table-area");
      if (tableArea) tableArea.style.display = "none";

      if (config.customRenderers?.[focus]) {
        await config.customRenderers[focus](host);
      } else if (focus === "dashboard") {
        host.innerHTML = `<div class="imis-standalone-readable"><div class="section-card-header hub-section-title"><h3>${esc(SUBMODULES.dashboard.title)}</h3><p class="small-note">${esc(SUBMODULES.dashboard.subtitle)}</p></div><div id="standaloneDashboardMount"><p class="small-note">Loading…</p></div></div>`;
        const stats = await safeDashboard();
        const mount = host.querySelector("#standaloneDashboardMount");
        if (mount) {
          mount.innerHTML = `${stats.demo ? '<p class="small-note imis-standalone-demo-note">Demo metrics (SSD)</p>' : ""}${kpiGrid(stats, config.kpiKeys)}`;
        }
      } else if (focus === "reports") {
        await renderReportsPanel(host, SUBMODULES.reports);
      } else if (SUBMODULES[focus]?.entity) {
        await renderEntityPanel(host, SUBMODULES[focus].entity, SUBMODULES[focus]);
      } else if (global.IMIS_MODULE_GAP_HUB?.renderGapPanel) {
        await global.IMIS_MODULE_GAP_HUB.renderGapPanel(host, config.moduleId, focus, SUBMODULES[focus] || {});
      } else {
        host.innerHTML = `<p class="small-note">Submodule "${esc(focus)}" loading…</p>`;
      }

      const subId =
        options?.[`${config.moduleId}SubId`] ||
        options?.submoduleId ||
        `${config.subIdPrefix || config.moduleId.split("-")[0]}-${focus === "dashboard" ? "dashboard" : focus}`;
      if (typeof global.injectHorizontalSubmoduleTabs === "function") {
        global.injectHorizontalSubmoduleTabs(config.moduleId, subId);
      }
      if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(host);
    }

    return { renderHub, resolveFocus, SUBMODULES };
  }

  global.IMIS_STANDALONE_HUB_FACTORY = createStandaloneHub;
})(typeof window !== "undefined" ? window : globalThis);
