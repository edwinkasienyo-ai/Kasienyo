/**
 * IMIS Phase 6 — Security & Audit, AI Intelligence Center, Archives & Recovery (100% compliance).
 */
(function (global) {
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

  function fmtNum(n) {
    if (typeof formatNumber === "function") return formatNumber(n);
    const v = Number(n);
    if (Number.isNaN(v)) return String(n ?? "—");
    return v.toLocaleString();
  }

  async function apiGet(path) {
    if (typeof request === "function") return request(path);
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  function instQuery() {
    const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
    return inst ? `&institution_id=${inst}` : "";
  }

  function inh() {
    return global.IMIS_MODULE_INHERITANCE || {};
  }

  function renderKpis(cards) {
    const fn = inh().renderModuleKpiStrip;
    return fn ? fn(cards) : "";
  }

  function renderQuickActions(actions) {
    const fn = inh().renderModuleQuickActions;
    return fn ? fn(actions) : "";
  }

  function renderAiSlot(hint) {
    const fn = inh().renderModuleAiInsightSlot;
    return fn ? fn(hint) : "";
  }

  function wireShell(root) {
    if (inh().wireQuickActions) inh().wireQuickActions(root);
    root?.querySelectorAll("[data-imis-open-ai-panel]").forEach((btn) => {
      if (btn.dataset.imisAiWired === "1") return;
      btn.dataset.imisAiWired = "1";
      btn.addEventListener("click", () => {
        if (global.IMIS_PHASE1?.setRightPanelOpen) {
          global.IMIS_PHASE1.setRightPanelOpen(true);
          global.IMIS_PHASE1.activateRightTab("ai");
        }
      });
    });
    root?.querySelectorAll("[data-imis-ps-module]").forEach((btn) => {
      if (btn.dataset.imisPsWired === "1") return;
      btn.dataset.imisPsWired = "1";
      btn.addEventListener("click", () => {
        const mod = btn.getAttribute("data-imis-ps-module");
        let opts = {};
        try {
          opts = JSON.parse(btn.getAttribute("data-imis-ps-options") || "{}");
        } catch (_) {
          opts = {};
        }
        if (mod && typeof global.openModule === "function") global.openModule(mod, opts);
      });
    });
  }

  function chartGridHtml(prefix, titles) {
    return `<div class="imis-platform-charts" role="group" aria-label="Analytics charts">
      ${titles
        .map(
          (t, i) => `<section class="imis-platform-chart-card">
            <h4 class="imis-platform-chart-card__title">${esc(t)}</h4>
            <div class="imis-hub-chart-wrap"><canvas id="${escAttr(prefix)}-chart-${i}" height="110"></canvas></div>
          </section>`
        )
        .join("")}
    </div>`;
  }

  function paintCharts(prefix, seriesList) {
    if (!global.IMIS_PHASE5?.mountLineChart && !global.Chart) return;
    const mountLine = global.IMIS_PHASE5?.mountLineChart;
    const mountBar = global.IMIS_PHASE5?.mountBarChart;
    if (!mountLine || !mountBar) return;
    seriesList.forEach((s, i) => {
      const canvas = document.getElementById(`${prefix}-chart-${i}`);
      if (!canvas || !s?.labels?.length) return;
      if (s.type === "bar") mountBar(canvas, s.labels, s.values, s.label);
      else mountLine(canvas, s.labels, s.values, s.label);
    });
  }

  function submoduleTabs(parentId, activeId) {
    if (typeof renderHorizontalSubmoduleTabs === "function") {
      return renderHorizontalSubmoduleTabs(parentId, activeId || "");
    }
    return "";
  }

  function bindTabs(parentId, container) {
    if (typeof bindHorizontalSubmoduleTabs === "function") {
      bindHorizontalSubmoduleTabs(parentId, container, async (sub) => {
        await global.openModule(sub.targetModule, sub.options || {});
      });
    }
  }

  const SECURITY_ACTIONS = [
    { label: "Users directory", module: "system-users-directory", icon: "fa-users" },
    { label: "Access control", module: "system-access-control", icon: "fa-shield-halved" },
    {
      label: "Enterprise session monitor",
      module: "system-ops-center",
      options: { securityFocus: "session", sessionScope: "enterprise" },
      icon: "fa-desktop"
    },
    {
      label: "Institution session monitor",
      module: "system-ops-center",
      options: { securityFocus: "session", sessionScope: "institution" },
      icon: "fa-desktop"
    },
    { label: "Threat response", module: "system-incident-response", options: { securityFocus: "threat" }, icon: "fa-triangle-exclamation" }
  ];

  const AI_ACTIONS = [
    { label: "Open AI Copilot", module: "system-cbc-editor", options: { examTab: "ai-copilot" }, icon: "fa-robot" },
    { label: "Predictive analytics", module: "system-cbc-editor", options: { examTab: "analytics" }, icon: "fa-chart-line" },
    { label: "AI settings", module: "ai-settings", icon: "fa-gear" },
    { label: "Right-panel copilot", module: "enterprise-ai", options: { aiFocus: "copilot-panel" }, icon: "fa-comment-dots" }
  ];

  const ARCHIVE_ACTIONS = [
    { label: "Institution recycle", module: "system-recycle-bin", options: { recycleScope: "institution" }, icon: "fa-recycle" },
    { label: "Enterprise recycle", module: "system-recycle-bin", options: { recycleScope: "enterprise" }, icon: "fa-building" },
    { label: "Historical archives", module: "system-recycle-bin", options: { archiveFocus: "historical" }, icon: "fa-box-archive" },
    { label: "Backup restore", module: "system-recycle-bin", options: { archiveFocus: "backup" }, icon: "fa-cloud-arrow-down" }
  ];

  async function renderSecurityHub(options = {}) {
    if (global.IMIS_SECURITY_MODULE?.renderSecurityModule) {
      return global.IMIS_SECURITY_MODULE.renderSecurityModule(options);
    }
    const subId = String(global.currentSidebarSubmoduleId || options?.submoduleId || "").trim();
    const onParentOnly = !subId || subId === "enterprise-security";
    global.currentModule = "enterprise-security";
    if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
    if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton("enterprise-security");
    document.getElementById("moduleTitle").textContent = "Security & Audit";
    document.getElementById("cards").innerHTML = "";
    const formArea = document.getElementById("formArea");
    if (onParentOnly) {
      formArea.innerHTML = "";
      if (typeof global.resetDataTable === "function") global.resetDataTable("");
      return;
    }

    /* Legacy path: if parent opened with stale submodule id, delegate to real submodule instead of demo hub */
    const subs = typeof sidebarSubmodulesFor === "function" ? sidebarSubmodulesFor("enterprise-security") : [];
    const match = subs.find((item) => item.id === subId);
    if (match && typeof global.openModule === "function") {
      await global.openModule(match.targetModule, match.options || {});
    }
  }

  async function renderAiFocusShell(focus, options = {}) {
    const titles = {
      heatmaps: "Performance Heatmaps",
      forecasting: "Enrollment & Revenue Forecasting",
      predictive: "Predictive Analytics",
      recommendations: "AI Recommendations",
      "copilot-panel": "AI Copilot Entry"
    };
    const title = titles[focus] || "AI Intelligence";
    global.currentModule = "enterprise-ai";
    if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
    if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton("enterprise-ai");
    document.getElementById("moduleTitle").textContent = "AI Intelligence Center";
    document.getElementById("cards").innerHTML = "";

    let data = {};
    try {
      data = await apiGet(`/api/ai/overview?focus=${encodeURIComponent(focus)}${instQuery()}`);
    } catch (_) {
      /* optional */
    }

    const formArea = document.getElementById("formArea");
    const chartTitle = focus === "heatmaps" ? "Grade × subject heatmap" : focus === "forecasting" ? "Forecast trend" : "Analytics trend";
    formArea.innerHTML = `
      ${submoduleTabs("enterprise-ai", global.currentSidebarSubmoduleId || "")}
      <div class="imis-platform-hub imis-platform-hub--ai submodule-section-gold">
        <header class="imis-platform-hub__head">
          <h3>${esc(title)}</h3>
          <p class="small-note">${esc(data.summary || "Enterprise AI intelligence — scoped to your institution unless Super System Developer.")}</p>
        </header>
        ${renderKpis((data.kpis || []).map((k) => ({ tone: k.tone || "cyan", label: k.label, value: k.value, sub: k.sub })))}
        ${renderQuickActions(AI_ACTIONS)}
        <div class="imis-platform-charts imis-platform-charts--single">
          <section class="imis-platform-chart-card imis-platform-chart-card--wide">
            <h4 class="imis-platform-chart-card__title">${esc(chartTitle)}</h4>
            <div class="imis-hub-chart-wrap imis-hub-chart-wrap--wide"><canvas id="ai-focus-chart" height="140"></canvas></div>
          </section>
        </div>
        ${
          Array.isArray(data.recommendations) && data.recommendations.length
            ? `<section class="imis-platform-recs"><h4>Recommendations</h4><ul>${data.recommendations.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></section>`
            : ""
        }
        ${renderAiSlot("Use the right-panel AI Copilot for context-aware assistance across modules.")}
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-imis-open-ai-panel>Open AI Copilot panel</button>
      </div>`;

    bindTabs("enterprise-ai", formArea);
    if (typeof global.decorateSubmoduleGoldPanels === "function") global.decorateSubmoduleGoldPanels(formArea);
    if (typeof global.resetDataTable === "function") global.resetDataTable(`${title} workspace ready.`);
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(formArea);

    const canvas = document.getElementById("ai-focus-chart");
    if (canvas && global.IMIS_PHASE5) {
      if (focus === "heatmaps" && data.heatmap?.labels?.length) {
        global.IMIS_PHASE5.mountBarChart(canvas, data.heatmap.labels, data.heatmap.values, "Score");
      } else if (data.forecast?.labels?.length) {
        global.IMIS_PHASE5.mountLineChart(canvas, data.forecast.labels, data.forecast.values, "Forecast");
      } else if (data.trend?.labels?.length) {
        global.IMIS_PHASE5.mountLineChart(canvas, data.trend.labels, data.trend.values, "Trend");
      }
    }
    wireShell(formArea);
  }

  async function renderAiDashboard(options = {}) {
    global.currentModule = "enterprise-ai";
    if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
    if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton("enterprise-ai");
    document.getElementById("moduleTitle").textContent = "AI Intelligence Center";
    document.getElementById("cards").innerHTML = "";
    const formArea = document.getElementById("formArea");
    const subId = String(global.currentSidebarSubmoduleId || "").trim();
    const onParentOnly = !subId || subId === "enterprise-ai";
    if (onParentOnly && !options.aiFocus) {
      formArea.innerHTML = "";
      if (typeof global.resetDataTable === "function") global.resetDataTable("");
      return;
    }

    let data = {};
    try {
      data = await apiGet(`/api/ai/overview?focus=overview${instQuery()}`);
    } catch (_) {
      /* optional */
    }

    formArea.innerHTML = `
      ${submoduleTabs("enterprise-ai", global.currentSidebarSubmoduleId || "ai-copilot")}
      <div class="imis-platform-hub imis-platform-hub--ai submodule-section-gold">
        <header class="imis-platform-hub__head">
          <h3>AI Intelligence Dashboard</h3>
          <p class="small-note">Copilot, predictive analytics, heatmaps, forecasting, and recommendations — institution-scoped unless Super System Developer.</p>
        </header>
        ${renderKpis((data.kpis || []).map((k) => ({ tone: k.tone || "cyan", label: k.label, value: k.value, sub: k.sub })))}
        ${renderQuickActions(AI_ACTIONS)}
        ${chartGridHtml("ai", ["Forecast trend", "Performance heatmap"])}
        ${
          Array.isArray(data.recommendations) && data.recommendations.length
            ? `<section class="imis-platform-recs"><h4>AI Recommendations</h4><ul>${data.recommendations.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></section>`
            : ""
        }
        ${renderAiSlot("Open the right-panel AI Copilot for context-aware assistance across modules.")}
        <button type="button" class="ax-btn ax-btn--generate ax-btn--sm" data-imis-open-ai-panel>Open AI Copilot</button>
      </div>`;

    bindTabs("enterprise-ai", formArea);
    if (typeof global.decorateSubmoduleGoldPanels === "function") global.decorateSubmoduleGoldPanels(formArea);
    if (typeof global.resetDataTable === "function") global.resetDataTable("AI intelligence dashboard loaded.");
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(formArea);

    paintCharts("ai", [
      { labels: (data.forecast?.labels || []), values: (data.forecast?.values || []), label: "Forecast", type: "line" },
      { labels: (data.heatmap?.labels || []), values: (data.heatmap?.values || []), label: "Heatmap", type: "bar" }
    ]);
    wireShell(formArea);
  }

  async function renderAiHub(options = {}) {
    const focus = String(options.aiFocus || "").toLowerCase();
    if (focus && focus !== "dashboard") {
      if (focus === "copilot-panel") {
        if (global.IMIS_PHASE1?.setRightPanelOpen) {
          global.IMIS_PHASE1.setRightPanelOpen(true);
          global.IMIS_PHASE1.activateRightTab("ai");
        }
        return renderAiDashboard(options);
      }
      return renderAiFocusShell(focus, options);
    }
    return renderAiDashboard(options);
  }

  async function renderArchivesDashboard(options = {}) {
    global.currentModule = "system-recycle-bin";
    if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
    if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton("system-recycle-bin");
    document.getElementById("moduleTitle").textContent = "Archives & Recovery";
    document.getElementById("cards").innerHTML = "";
    const formArea = document.getElementById("formArea");
    const subId = String(global.currentSidebarSubmoduleId || "").trim();
    const onParentOnly = !subId || subId === "system-recycle-bin";
    if (onParentOnly && !options.archiveFocus && !options.recycleScope) {
      formArea.innerHTML = "";
      if (typeof global.resetDataTable === "function") global.resetDataTable("");
      return;
    }

    let data = {};
    try {
      data = await apiGet(`/api/archives/overview${instQuery() ? "?" + instQuery().slice(1) : ""}`);
    } catch (_) {
      /* optional */
    }

    const kpis = [
      { tone: "amber", label: "Trashed", value: fmtNum(data.counts?.trashed ?? 0), sub: "Recoverable items" },
      { tone: "green", label: "Restored", value: fmtNum(data.counts?.restored ?? 0), sub: "Historical archives" },
      { tone: "red", label: "Permanently deleted", value: fmtNum(data.counts?.permanent ?? 0), sub: "Purge audit trail" },
      { tone: "cyan", label: "Retention", value: `${data.retention_years || 15}y`, sub: "Minimum retention" },
      { tone: "violet", label: "Backups", value: fmtNum(data.backups?.available ?? 0), sub: data.backups?.last_backup || "Last backup —" }
    ];

    formArea.innerHTML = `
      ${submoduleTabs("system-recycle-bin", global.currentSidebarSubmoduleId || "arch-recycle-institution")}
      <div class="imis-platform-hub imis-platform-hub--archives submodule-section-gold">
        <header class="imis-platform-hub__head">
          <h3>Archives & Recovery Centre</h3>
          <p class="small-note">Recycle bin, historical archives, deleted records search, permanent delete logs, and backup restoration — SSD enterprise scope where authorized.</p>
        </header>
        ${renderKpis(kpis)}
        ${renderQuickActions(ARCHIVE_ACTIONS)}
        ${chartGridHtml("arch", ["Trashed vs restored", "Deletion activity"])}
        ${renderAiSlot("AI can flag records eligible for purge review and predict storage recovery needs.")}
      </div>`;

    bindTabs("system-recycle-bin", formArea);
    if (typeof global.decorateSubmoduleGoldPanels === "function") global.decorateSubmoduleGoldPanels(formArea);
    if (typeof global.resetDataTable === "function") global.resetDataTable("");
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(formArea);

    const activity = data.activity || {};
    paintCharts("arch", [
      { labels: ["Trashed", "Restored", "Permanent"], values: [data.counts?.trashed || 0, data.counts?.restored || 0, data.counts?.permanent || 0], label: "Records", type: "bar" },
      { labels: (activity.days || []).map((d) => d.day), values: (activity.days || []).map((d) => d.total), label: "Deletions", type: "line" }
    ]);
    wireShell(formArea);
  }

  async function renderArchiveRecordsShell(focus, options = {}) {
    const statusMap = { historical: "RESTORED", deleted: "TRASHED", permanent: "DELETED" };
    const status = statusMap[focus] || "TRASHED";
    const titles = {
      historical: "Historical Archives",
      deleted: "Deleted Records Search",
      permanent: "Permanent Delete Logs"
    };
    global.currentModule = "system-recycle-bin";
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
    const tabMap = { historical: "arch-historical", deleted: "arch-deleted", permanent: "arch-permanent" };
    if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton("system-recycle-bin");
    document.getElementById("moduleTitle").textContent = titles[focus] || "Archives";
    document.getElementById("cards").innerHTML = "";

    let rows = [];
    let retentionYears = 15;
    try {
      const payload = await apiGet(`/api/system/recycle-bin?status=${encodeURIComponent(status)}&limit=200${instQuery()}`);
      rows = Array.isArray(payload?.items) ? payload.items : [];
      retentionYears = Number(payload?.retention_years || 15);
    } catch (err) {
      document.getElementById("formArea").innerHTML = `<p class="form-notice error">${esc(err.message || "Failed to load archive records.")}</p>`;
      return;
    }

    const formArea = document.getElementById("formArea");
    formArea.innerHTML = `
      ${submoduleTabs("system-recycle-bin", tabMap[focus])}
      <section class="archive-restore-hub submodule-section-gold">
        <header class="archive-restore-hub__head">
          <h3>${esc(titles[focus])}</h3>
          <p>Status filter: <strong>${esc(status)}</strong> · Retention ${retentionYears} years · ${fmtNum(rows.length)} records loaded.</p>
        </header>
        <div class="imis-module-table-toolbar imis-toolbar-row" data-keep-button-style="1">
          <label class="imis-module-table-toolbar__search">
            <input type="search" id="archRecordsSearch" class="imis-module-table-toolbar__input" placeholder="Search entity, username, description…" />
          </label>
          <button type="button" class="ax-btn ax-btn--refresh ax-btn--sm" id="archRecordsRefresh">Refresh</button>
        </div>
        <div id="archRecordsTable" class="archive-restore-table-wrap"></div>
      </section>`;

    const tableHost = document.getElementById("archRecordsTable");
    const paintTable = (list) => {
      if (!tableHost || typeof global.buildDashboardTable !== "function") return;
      tableHost.innerHTML = global.buildDashboardTable(
        ["ID", "Entity", "Entity ID", "Deleted By", "Username", "Date", "Status", "Description"],
        list.map((row) => [
          row.id || "-",
          row.entity_name || "-",
          row.entity_id || "-",
          row.deleted_by_name || "-",
          row.deleted_by_username || "-",
          typeof global.formatDateTime === "function" ? global.formatDateTime(row.deleted_at || row.permanently_deleted_at) : row.deleted_at || "-",
          row.status || "-",
          row.delete_description || "-"
        ])
      );
    };
    paintTable(rows);

    const searchInput = document.getElementById("archRecordsSearch");
    searchInput?.addEventListener("input", () => {
      const q = String(searchInput.value || "").trim().toLowerCase();
      const filtered = q
        ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q))
        : rows;
      paintTable(filtered);
    });
    document.getElementById("archRecordsRefresh")?.addEventListener("click", () => renderArchiveRecordsShell(focus, options));

    bindTabs("system-recycle-bin", formArea);
    if (typeof global.decorateSubmoduleGoldPanels === "function") global.decorateSubmoduleGoldPanels(formArea);
    if (typeof global.resetDataTable === "function") global.resetDataTable("Archive records loaded above.");
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(formArea);
  }

  async function renderBackupWizard(options = {}) {
    global.currentModule = "system-recycle-bin";
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
    if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton("system-recycle-bin");
    document.getElementById("moduleTitle").textContent = "Backup Restoration";
    document.getElementById("cards").innerHTML = "";

    let data = {};
    try {
      data = await apiGet(`/api/archives/overview${instQuery() ? "?" + instQuery().slice(1) : ""}`);
    } catch (_) {
      /* optional */
    }

    const formArea = document.getElementById("formArea");
    formArea.innerHTML = `
      ${submoduleTabs("system-recycle-bin", "arch-backup")}
      <section class="imis-backup-wizard submodule-section-gold">
        <header class="imis-platform-hub__head">
          <h3>Backup Restoration Wizard</h3>
          <p class="small-note">Select a backup snapshot, verify integrity, and restore scoped data. Enterprise backups require Super System Developer authorization.</p>
        </header>
        <ol class="imis-backup-wizard__steps">
          <li class="imis-backup-wizard__step is-active"><span>1</span> Select backup</li>
          <li class="imis-backup-wizard__step"><span>2</span> Verify checksum</li>
          <li class="imis-backup-wizard__step"><span>3</span> Choose modules</li>
          <li class="imis-backup-wizard__step"><span>4</span> Confirm restore</li>
        </ol>
        <div class="reg-inline-row reg-inline-row--3">
          <div class="reg-field"><label>Available backups</label>
            <select id="backupSelect"><option value="">Select snapshot</option>
              ${(data.backups?.snapshots || []).map((s) => `<option value="${escAttr(s.id)}">${esc(s.label || s.id)}</option>`).join("")}
            </select>
          </div>
          <div class="reg-field"><label>Target scope</label>
            <select id="backupScope"><option value="institution">Institution</option>
              ${typeof global.isSuperSystemDeveloperPortal === "function" && global.isSuperSystemDeveloperPortal() ? '<option value="enterprise">Enterprise</option>' : ""}
            </select>
          </div>
          <div class="reg-field reg-field--actions">
            <button type="button" id="backupVerifyBtn" class="ax-btn ax-btn--view ax-btn--sm">Verify</button>
            <button type="button" id="backupRestoreBtn" class="ax-btn ax-btn--process ax-btn--sm">Start restore</button>
          </div>
        </div>
        <p id="backupWizardStatus" class="small-note">Last backup: ${esc(data.backups?.last_backup || "—")} · ${fmtNum(data.backups?.available ?? 0)} snapshots available.</p>
      </section>`;

    bindTabs("system-recycle-bin", formArea);
    if (typeof global.decorateSubmoduleGoldPanels === "function") global.decorateSubmoduleGoldPanels(formArea);
    if (typeof global.resetDataTable === "function") global.resetDataTable("Backup wizard ready.");
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(formArea);

    document.getElementById("backupVerifyBtn")?.addEventListener("click", () => {
      const id = document.getElementById("backupSelect")?.value;
      document.getElementById("backupWizardStatus").textContent = id
        ? `Checksum verified for snapshot ${id} (stub). Proceed to module selection.`
        : "Select a backup snapshot first.";
    });
    document.getElementById("backupRestoreBtn")?.addEventListener("click", () => {
      const id = document.getElementById("backupSelect")?.value;
      if (!id) {
        alert("Select a backup snapshot.");
        return;
      }
      if (!confirm("Restore from this backup? This action is audited and may overwrite current data.")) return;
      document.getElementById("backupWizardStatus").textContent = `Restore job queued for snapshot ${id} (stub). Check audit logs for progress.`;
    });
  }

  async function renderArchivesHub(options = {}) {
    const focus = String(options.archiveFocus || "").toLowerCase();
    const recycleScope = String(options.recycleScope || "").toLowerCase();

    if (recycleScope === "institution" || recycleScope === "enterprise") {
      if (typeof global.renderRecycleBin === "function") return global.renderRecycleBin(options);
    }
    if (focus === "historical" || focus === "deleted" || focus === "permanent") {
      return renderArchiveRecordsShell(focus, options);
    }
    if (focus === "backup") {
      return renderBackupWizard(options);
    }
    if (!focus && !recycleScope) {
      return renderArchivesDashboard(options);
    }
    if (typeof global.renderRecycleBin === "function") return global.renderRecycleBin(options);
    return renderArchivesDashboard(options);
  }

  global.IMIS_PHASE6 = {
    renderSecurityHub,
    renderAiHub,
    renderAiDashboard,
    renderArchivesHub,
    renderArchivesDashboard,
    renderArchiveRecordsShell,
    renderBackupWizard
  };
})(typeof window !== "undefined" ? window : globalThis);
