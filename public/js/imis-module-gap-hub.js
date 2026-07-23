/**
 * IMIS generic module-gap hub — renders submodules via /api/module-gap/:module/:focus (rev340).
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

  function kpiGrid(stats = {}) {
    const keys = [
      { key: "records", label: "Records" },
      { key: "pending", label: "Pending" },
      { key: "completed", label: "Completed" },
      { key: "compliance_pct", label: "Compliance %" }
    ];
    return `<div class="imis-gap-kpi-grid">${keys
      .map(
        (k) =>
          `<div class="imis-gap-kpi"><span class="imis-gap-kpi__value">${esc(stats[k.key] ?? 0)}</span><span class="imis-gap-kpi__label">${esc(k.label)}</span></div>`
      )
      .join("")}</div>`;
  }

  function tableHtml(rows = []) {
    const cols = ["Ref", "Title", "Status", "Updated"];
    return `<div class="imis-gap-table-wrap"><table class="dashboard-table"><thead><tr>${cols
      .map((c) => `<th>${esc(c)}</th>`)
      .join("")}</tr></thead><tbody>${
      rows.length
        ? rows
            .map(
              (r) =>
                `<tr><td>${esc(r.ref || r.id)}</td><td>${esc(r.title || "")}</td><td>${esc(r.status || "")}</td><td>${esc(r.updated_at || "")}</td></tr>`
            )
            .join("")
        : `<tr><td colspan="4">No records yet.</td></tr>`
    }</tbody></table></div>`;
  }

  async function renderGapPanel(host, moduleId, focus, meta = {}) {
    let payload = { stats: {}, rows: [], demo: true };
    try {
      payload = await api(`/api/module-gap/${encodeURIComponent(moduleId)}/${encodeURIComponent(focus)}`);
    } catch (_e) {
      payload.demo = true;
    }
    const title = meta.title || focus.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const subtitle = meta.subtitle || `${moduleId} workspace`;
    host.innerHTML = `
      <div class="imis-gap-readable">
        <div class="section-card-header hub-section-title submodule-section-gold">
          <h3>${esc(title)}</h3>
          <p class="small-note">${esc(subtitle)}${payload.demo ? ' <span class="imis-gap-demo-tag">(demo)</span>' : ""}</p>
        </div>
        ${kpiGrid(payload.stats || {})}
        <div class="imis-toolbar-row" data-keep-button-style="1">
          <button type="button" class="ax-btn ax-btn--register ax-btn--sm" id="gapHubNew">New</button>
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="gapHubRefresh">Refresh</button>
        </div>
        <div id="gapHubTable">${tableHtml(payload.rows || [])}</div>
      </div>`;
    host.querySelector("#gapHubRefresh")?.addEventListener("click", () => renderGapPanel(host, moduleId, focus, meta));
    host.querySelector("#gapHubNew")?.addEventListener("click", async () => {
      try {
        const result = await api(`/api/module-gap/${encodeURIComponent(moduleId)}/${encodeURIComponent(focus)}`, {
          method: "POST",
          body: JSON.stringify({ title: "New record" })
        });
        alert(result.message || "Saved.");
        await renderGapPanel(host, moduleId, focus, meta);
      } catch (err) {
        alert(err.message || "Saved locally (demo).");
      }
    });
  }

  const CUSTOM_RENDERERS = {
    "hr-staff-hub": {
      "staff-appraisal": (host) => global.IMIS_STAFF_APPRAISAL?.renderStaffAppraisal?.(host)
    }
  };

  async function renderModuleGapHub(moduleId, options = {}, config = {}) {
    const focusKey = config.focusKey || `${String(moduleId).split("-")[0]}Focus`;
    const focus = String(options[focusKey] || options.focus || config.defaultFocus || "dashboard").toLowerCase();
    const title = config.title || moduleId.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    global.currentModule = moduleId;
    const meta = (config.submodules && config.submodules[focus]) || { title: focus, subtitle: `${title} — ${focus}` };
    const focusLabel = meta.title || focus.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const host =
      global.IMIS_HUB_MOUNT?.prepareHubMount({
        sidebarId: moduleId,
        parentTitle: title,
        title: focusLabel,
        statusMessage: `${focusLabel} loaded.`,
        cardsHtml: ""
      }) || document.getElementById("formArea");
    if (!host) return;
    if (typeof global.resetDataTable === "function") global.resetDataTable("");
    const tableArea = document.querySelector(".main-content .table-area");
    if (tableArea) tableArea.style.display = "none";

    const customFn = CUSTOM_RENDERERS[moduleId]?.[focus];
    if (typeof customFn === "function") {
      await customFn(host);
    } else {
      await renderGapPanel(host, moduleId, focus, meta);
    }
    const subId = options?.submoduleId || `${config.subIdPrefix || moduleId.split("-")[0]}-${focus}`;
    if (typeof global.injectHorizontalSubmoduleTabs === "function") {
      global.injectHorizontalSubmoduleTabs(moduleId, subId);
    }
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(host);
  }

  global.IMIS_MODULE_GAP_HUB = {
    renderGapPanel,
    renderModuleGapHub
  };
})(typeof window !== "undefined" ? window : globalThis);
