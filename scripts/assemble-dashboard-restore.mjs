import fs from "fs";
import path from "path";

const root = path.resolve(".");
const read = (f) => {
  const p = path.join(root, f);
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
};

const parts = [
  read("tmp-ex-normalizeGradeKey.txt"),
  read("tmp-full-0785.txt"),
  read("tmp-ex-mapPerformanceLegendRows.txt"),
  read("tmp-renderInstitutionAnalyticsGrid.txt").split("function buildConicGradient")[0],
  read("tmp-buildEnterpriseMixItems.txt"),
  read("tmp-buildPerformanceDonutPayload.txt"),
  read("tmp-full-77c0.txt").replace(/function mountDonutPanel[\s\S]*?applyDonutSwatchColors\(host\);\s*}/, `function mountDonutPanel(host, segments = [], legendItems = []) {
  if (!host) return;
  host.innerHTML = renderDonutPanel(segments, legendItems);
}`),
  read("tmp-full-98f1.txt"),
  read("tmp-misconduct-full.txt"),
  read("tmp-f734-misconduct.txt"),
];

const custom = `
const DASHBOARD_SUMMARY_CACHE_MS = 1500;
const dashboardSummaryCache = { key: "", fetchedAt: 0, data: null };
let dashboardPerformanceAcademicYear = "";

function formatDashboardStatValue(key, value) {
  const k = String(key || "").toLowerCase();
  if (k.includes("fee")) return formatMoney(value);
  return formatNumber(value);
}

function hasDashboardPerformanceRecords(data = {}) {
  if (Number(data.performanceMarksCount || 0) > 0) return true;
  if (Array.isArray(data.performanceByExam) && data.performanceByExam.length) return true;
  if (Array.isArray(data.performanceTrendByTerm) && data.performanceTrendByTerm.length) return true;
  return false;
}

function touchDashboardActivity() {}
function pauseDashboardUserInteraction() {}

function wireDashboardAlertClicks(host) {
  if (!host) return;
  host.querySelectorAll(".dashboard-alert[data-alert-target]").forEach((el) => {
    el.addEventListener("click", () => {
      const target = el.dataset.alertTarget;
      if (target) openModule(target);
    });
  });
}

function renderDashboardInstitutionPicker(data = {}) {
  if (!isSuperSystemDeveloperPortal()) return "";
  const options = Array.isArray(data.institutionPickerOptions) ? data.institutionPickerOptions : [];
  if (!options.length) return "";
  const current = Number(window.dashboardInstitutionOverride || 0);
  const opts = options
    .map((row) => {
      const id = Number(row.institution_id || row.id || 0);
      const label = row.institution_name || row.name || row.institution_code || ("Institution " + id);
      return '<option value="' + id + '"' + (id === current ? ' selected' : '') + '>' + escapeHtml(label) + '</option>';
    })
    .join("");
  return \`<div class="dashboard-institution-picker">
    <label for="dashboardInstitutionPicker">View institution</label>
    <select id="dashboardInstitutionPicker" class="dash-institution-picker" aria-label="Select institution for dashboard">
      <option value="">\${escapeHtml(portalContext?.institution_name || "Default scope")}</option>
      \${opts}
    </select>
  </div>\`;
}

function wireDashboardInstitutionPicker(panel, scope = "institution") {
  const select = panel?.querySelector("#dashboardInstitutionPicker");
  if (!select || select.dataset.wired === "1") return;
  select.dataset.wired = "1";
  select.addEventListener("change", () => {
    const val = Number(select.value || 0);
    window.dashboardInstitutionOverride = val || 0;
    dashboardSummaryCache.key = "";
    loadDashboard({ scope, institutionOverride: val });
  });
}

function renderEnterpriseAnalyticsGrid(stats = {}, data = {}) {
  const populationItems = buildEnterprisePopulationLevelItems(data);
  return \`
    <div class="dashboard-charts-grid">
      <div class="dashboard-detail-card dashboard-detail-card--population">
        <h4>Population per Level</h4>
        \${renderHorizontalLevelBar(populationItems, "level")}
      </div>
      <div class="dashboard-detail-card dashboard-detail-card--staff">
        <h4>Staff</h4>
        <div class="dash-donut-host" data-donut-host="staff"></div>
      </div>
      <div class="dashboard-detail-card dashboard-detail-card--matrix">
        <h4>Enterprise Matrix</h4>
        <div class="dash-donut-host" data-donut-host="matrix"></div>
      </div>
      <div class="dashboard-detail-card dashboard-detail-card--misconduct">
        <h4>Misconduct &amp; Indiscipline Track</h4>
        <div data-misconduct-panel data-misconduct-host="summary">\${renderMisconductTrackPanel(data)}</div>
      </div>
      <div class="dashboard-detail-card dashboard-detail-card--performance">
        \${renderPerformanceCardHeader(data.selectedAcademicYear || data.performanceYear)}
        \${renderPerformanceAdvancedShell()}
      </div>
    </div>\`;
}

function renderInstitutionAnalyticsGrid(stats = {}, data = {}) {
  const populationItems = buildInstitutionPopulationGradeItems(data);
  return \`
    <div class="dashboard-charts-grid">
      <div class="dashboard-detail-card dashboard-detail-card--population">
        <h4>Institution Population</h4>
        \${renderHorizontalLevelBar(populationItems, "grade")}
      </div>
      <div class="dashboard-detail-card dashboard-detail-card--staff">
        <h4>Staff</h4>
        <div class="dash-donut-host" data-donut-host="staff"></div>
      </div>
      <div class="dashboard-detail-card dashboard-detail-card--matrix">
        <h4>Institution Matrix</h4>
        \${renderInstitutionAttendanceMatrix(data)}
      </div>
      <div class="dashboard-detail-card dashboard-detail-card--misconduct">
        <h4>Misconduct &amp; Indiscipline Track</h4>
        <div data-misconduct-panel data-misconduct-host="summary">\${renderMisconductTrackPanel(data)}</div>
      </div>
      <div class="dashboard-detail-card dashboard-detail-card--performance">
        \${renderPerformanceCardHeader(data.selectedAcademicYear || data.performanceYear)}
        \${renderPerformanceAdvancedShell()}
      </div>
    </div>\`;
}

function isDashboardModuleActive() {
  return ["dashboard", "dashboard-enterprise", "dashboard-institution"].includes(String(currentModule || ""));
}

function syncDashboardChrome() {
  const topAreaEl = document.getElementById("dashboardTopArea");
  const alertRibbonEl = document.getElementById("admissionAlertRibbon");
  const analyticsEl = document.getElementById("dashboardAnalyticsPanel");
  const cardsEl = document.getElementById("cards");
  const tableAreaEl = document.querySelector(".main-content .table-area");
  const formAreaEl = document.getElementById("formArea");
  const onDashboard = isDashboardModuleActive();
  if (topAreaEl) {
    topAreaEl.hidden = !onDashboard;
    if (!onDashboard) topAreaEl.innerHTML = "";
  }
  if (alertRibbonEl) alertRibbonEl.hidden = !onDashboard;
  if (analyticsEl) {
    if (!onDashboard) {
      analyticsEl.hidden = true;
      analyticsEl.innerHTML = "";
    }
  }
  if (cardsEl) {
    cardsEl.classList.toggle("cards--dashboard-hidden", !onDashboard);
    if (!onDashboard) cardsEl.innerHTML = "";
  }
  if (tableAreaEl) tableAreaEl.style.display = onDashboard ? "none" : "";
  if (formAreaEl && !onDashboard) formAreaEl.innerHTML = "";
}

function resolveDashboardScope(options = {}) {
  if (options.scope === "enterprise" || options.scope === "institution") return options.scope;
  if (currentModule === "dashboard-enterprise") return "enterprise";
  if (currentModule === "dashboard-institution") return "institution";
  if (options.enterprise === true) return "enterprise";
  if (options.institution === true) return "institution";
  return isSuperSystemDeveloperPortal() ? "enterprise" : "institution";
}

function dashboardModuleIdForScope(scope = "institution") {
  return scope === "enterprise" ? "dashboard-enterprise" : "dashboard-institution";
}

function renderDashboardAlertsPanel(data = {}) {
  const alertsMarkup = (data.alerts || [])
    .map((alert) => {
      const severity = escapeHtml(alert.severity || "info");
      const blinkClass = alert.blink ? " dashboard-alert-blink" : "";
      return \`<div class="dashboard-alert dashboard-alert--modern \${severity}\${blinkClass}">
          <strong>\${escapeHtml(alert.title || "Alert")}</strong>
          <p>\${escapeHtml(alert.message || "")}</p>
        </div>\`;
    })
    .join("");
  const announcementMarkup = (data.announcements || [])
    .map(
      (item) => \`<div class="dashboard-announcement dashboard-announcement--modern">
          <h4>\${escapeHtml(item.title || "Announcement")}</h4>
          <p>\${escapeHtml(item.message || "")}</p>
          <small>Audience: \${escapeHtml(item.audience || "All")} · \${escapeHtml(formatDateTime(item.created_at))}</small>
        </div>\`
    )
    .join("");
  if (!isDashboardWidgetVisible("dashboard-alerts-announcements")) return "";
  return \`<section class="dashboard-section dashboard-alerts-priority alerts-top-slot dashboard-panel-modern">
      <h3>Alerts & Announcements</h3>
      <div class="dashboard-alerts-priority-grid">
        <div class="dashboard-alerts-priority-col">
          <h4>System Alerts</h4>
          <div class="dashboard-alerts">\${alertsMarkup || '<p class="dashboard-empty-chip">No active system alerts.</p>'}</div>
        </div>
        <div class="dashboard-alerts-priority-col">
          <h4>Active Announcements</h4>
          <div class="dashboard-announcements">\${announcementMarkup || '<p class="dashboard-empty-chip">No active announcements.</p>'}</div>
        </div>
      </div>
    </section>\`;
}

function renderDashboardAnalytics(stats = {}, data = {}, scope = "institution") {
  const panel = document.getElementById("dashboardAnalyticsPanel");
  if (!panel || !isDashboardModuleActive()) {
    if (panel) {
      panel.hidden = true;
      panel.innerHTML = "";
    }
    return;
  }
  const scopeTitle = scope === "enterprise" ? "ENTERPRISE DASHBOARD" : "INSTITUTION DASHBOARD";
  panel.hidden = false;
  panel.innerHTML = \`
    <h2 class="dashboard-scope-title dashboard-scope-title--highlight">\${scopeTitle}</h2>
    \${renderDashboardInstitutionPicker(data)}
    \${renderDashboardKpiCards(stats, data, scope)}
    \${scope === "enterprise" ? renderEnterpriseAnalyticsGrid(stats, data) : renderInstitutionAnalyticsGrid(stats, data)}
  \`;
  lazyPaintDashboardDonuts(panel, stats, data, scope);
  wireDashboardInstitutionPicker(panel, scope);
  const misPanel = panel.querySelector("[data-misconduct-panel]");
  if (misPanel) wireMisconductDashboardPanel(misPanel, scope);
  const perfCard = panel.querySelector(".dashboard-detail-card--performance");
  if (perfCard) {
    paintPerformanceAdvancedCharts(perfCard, data, scope);
    wireDashboardChartResize(perfCard);
    wireDashboardPerformanceYearSelect(perfCard, scope);
  }
}

async function loadDashboard(options = {}) {
  const { silent = false, skipAutoRefresh = false } = options;
  const scope = resolveDashboardScope(options);
  const institutionOverride = Number(options.institutionOverride || window.dashboardInstitutionOverride || 0) || 0;
  currentDashboardScope = scope;
  currentModule = dashboardModuleIdForScope(scope);
  currentSidebarSubmoduleId = null;
  syncDashboardChrome();
  const tableAreaMain = document.querySelector(".main-content .table-area");
  if (tableAreaMain) tableAreaMain.style.display = "none";
  setActiveSidebarButton(currentModule);
  const titleEl = document.getElementById("moduleTitle");
  if (titleEl) {
    titleEl.textContent = scope === "enterprise" ? "Enterprise Dashboard" : "Institution Dashboard";
  }
  const analyticsEl = document.getElementById("dashboardAnalyticsPanel");
  if (analyticsEl) {
    analyticsEl.hidden = false;
    analyticsEl.innerHTML = renderDashboardAnalyticsSkeleton();
  }
  const cardsEl = document.getElementById("cards");
  if (cardsEl) {
    cardsEl.classList.remove("cards--dashboard-hidden");
    cardsEl.hidden = false;
  }
  try {
    const year = dashboardPerformanceAcademicYear || getCurrentAcademicYear();
    let summaryUrl = \`/api/dashboard/summary?scope=\${encodeURIComponent(scope)}&academic_year=\${encodeURIComponent(year)}\`;
    if (isSuperSystemDeveloperPortal() && scope === "institution" && institutionOverride) {
      summaryUrl += \`&institution_id=\${encodeURIComponent(String(institutionOverride))}\`;
    }
    const data = await request(summaryUrl);
    if (data.performanceYear) dashboardPerformanceAcademicYear = data.performanceYear;
    else if (data.selectedAcademicYear) dashboardPerformanceAcademicYear = data.selectedAcademicYear;
    renderDashboardCards(data.stats || {});
    renderDashboardAnalytics(data.stats || {}, data, scope);
    const topAreaEl = document.getElementById("dashboardTopArea");
    if (topAreaEl) {
      topAreaEl.hidden = false;
      topAreaEl.innerHTML = renderDashboardAlertsPanel(data);
      wireDashboardAlertClicks(topAreaEl);
    }
    const formAreaEl = document.getElementById("formArea");
    if (formAreaEl) formAreaEl.innerHTML = "";
    document.getElementById("tableHead").innerHTML = "";
    document.getElementById("tableBody").innerHTML = "";
    if (!skipAutoRefresh) startDashboardAutoRefresh();
  } catch (error) {
    if (!silent) alert(error.message);
    if (analyticsEl && !silent) {
      analyticsEl.innerHTML = \`<div class="form-notice error">\${escapeHtml(error.message || "Dashboard could not load.")}</div>\`;
    }
  }
}

window.syncDashboardChrome = syncDashboardChrome;
window.INSTITUTION_GRADE_LADDER = INSTITUTION_GRADE_LADDER;
`;

let block = parts.filter(Boolean).join("\n\n") + custom;

// Remove duplicate function tails from partial patches
block = block.replace(/function __removedDuplicate[\s\S]*?function __cleanupMisconductDupMarker\(\) \{\}/g, "");
block = block.replace(/function renderInstitutionAnalyticsGrid[\s\S]*?(?=function getCurrentAcademicYear)/g, "");
block = block.replace(/function renderEnterpriseAnalyticsGrid[\s\S]*?(?=function renderInstitutionAnalyticsGrid|function getCurrentAcademicYear)/g, "");

const dashPath = path.join(root, "public/dashboard.js");
let dash = fs.readFileSync(dashPath, "utf8");

dash = dash.replace(
  'const CLIENT_UI_BUNDLE_ID = "rev154-dashboard-recovery";',
  'const CLIENT_UI_BUNDLE_ID = "rev155-full-dashboard-restore";'
);
dash = dash.replace(
  "let currentModule = \"dashboard\";",
  `let currentModule = "dashboard";
let currentDashboardScope = "institution";`
);

const marker = "function renderDashboardCards(stats) {";
if (!dash.includes(marker)) {
  console.error("Marker not found");
  process.exit(1);
}
if (dash.includes("function renderDashboardAnalytics(stats")) {
  console.log("Analytics already present — replacing block");
  const start = dash.indexOf("const INSTITUTION_GRADE_LADDER");
  const end = dash.indexOf(marker);
  if (start >= 0 && end > start) {
    dash = dash.slice(0, start) + block + "\n\n" + dash.slice(end);
  }
} else {
  dash = dash.replace(marker, block + "\n\n" + marker);
}

// Replace old loadDashboard
const loadStart = dash.indexOf("async function loadDashboard(options = {}) {");
const loadEnd = dash.indexOf("async function loadParentOrBomResults()", loadStart);
if (loadStart >= 0 && loadEnd > loadStart) {
  // loadDashboard now in block — remove duplicate
  const oldLoad = dash.slice(loadStart, loadEnd);
  if (!oldLoad.includes("resolveDashboardScope")) {
    dash = dash.slice(0, loadStart) + dash.slice(loadEnd);
  }
}

// Fix openModule dashboard routes
dash = dash.replace(
  `  if (targetModule === "dashboard-enterprise" || targetModule === "dashboard-institution" || targetModule === "dashboard") {
    return loadDashboard();
  }`,
  `  if (targetModule === "dashboard-enterprise") return loadDashboard({ scope: "enterprise", ...options });
  if (targetModule === "dashboard-institution") return loadDashboard({ scope: "institution", ...options });
  if (targetModule === "dashboard") return loadDashboard(options);`
);

// Fix auto-refresh
dash = dash.replace(
  `    if (currentModule !== "dashboard") {
      stopDashboardAutoRefresh();
      return;
    }`,
  `    if (!isDashboardModuleActive()) {
      stopDashboardAutoRefresh();
      return;
    }`
);

fs.writeFileSync(dashPath, dash);
console.log("Patched dashboard.js, block size", block.length);
