import fs from "fs";
import path from "path";

const root = path.resolve(".");
const dashPath = path.join(root, "public/dashboard.js");
let dash = fs.readFileSync(dashPath, "utf8");

const BUNDLE = "rev157-rev150-restore";

dash = dash.replace(
  /const CLIENT_UI_BUNDLE_ID = "[^"]+";/,
  `const CLIENT_UI_BUNDLE_ID = "${BUNDLE}";`
);

if (!dash.includes("dashboardPerformanceFilters")) {
  dash = dash.replace(
    "let dashboardPerformanceAcademicYear = \"\";",
    `let dashboardPerformanceAcademicYear = "";
const dashboardPerformanceFilters = {
  mode: "aggregate",
  grade: "",
  stream: "",
  activeLearnerIds: [],
  pendingLearnerIds: new Set()
};`
  );
}

if (!dash.includes("function buildEnterprisePopulationDonutPayload")) {
  dash = dash.replace(
    "function buildPopulationDonutPayload(data = {}) {",
    `function buildEnterprisePopulationDonutPayload(data = {}) {
  const items = buildEnterprisePopulationLevelItems(data);
  const segments = items.map((item, index) => ({
    color: item.color || chartColorAt(index),
    value: Number(item.value || 0)
  }));
  const legend = items.map((item, index) => ({
    color: item.color || chartColorAt(index),
    label: item.label,
    detail: formatNumber(item.value || 0)
  }));
  return { segments, legend };
}

function buildPopulationDonutPayload(data = {}) {`
  );

  dash = dash.replace(
    `    const population = buildPopulationDonutPayload(data);
    const staff = buildStaffDonutPayload(stats, data);`,
    `    const population =
      scope === "enterprise" ? buildEnterprisePopulationDonutPayload(data) : buildPopulationDonutPayload(data);
    const staff = buildStaffDonutPayload(stats, data);`
  );
}

dash = dash.replace(
  `      <div class="dashboard-detail-card dashboard-detail-card--population">
        <h4>Population per Level</h4>
        \${renderHorizontalLevelBar(populationItems, "level")}
      </div>`,
  `      <div class="dashboard-detail-card dashboard-detail-card--population">
        <h4>Population per Level</h4>
        <div class="dash-donut-host" data-donut-host="population"></div>
      </div>`
);

dash = dash.replace(
  `function renderEnterpriseAnalyticsGrid(stats = {}, data = {}) {
  const populationItems = buildEnterprisePopulationLevelItems(data);
  return`,
  `function renderEnterpriseAnalyticsGrid(stats = {}, data = {}) {
  return`
);

dash = dash.replace(
  `      <div class="dashboard-detail-card dashboard-detail-card--population">
        <h4>Institution Population</h4>
        \${renderHorizontalLevelBar(populationItems, "grade")}
      </div>`,
  `      <div class="dashboard-detail-card dashboard-detail-card--population">
        <h4>Institution Population</h4>
        <div class="dash-donut-host" data-donut-host="population"></div>
      </div>`
);

dash = dash.replace(
  `function renderInstitutionAnalyticsGrid(stats = {}, data = {}) {
  const populationItems = buildInstitutionPopulationGradeItems(data);
  return`,
  `function renderInstitutionAnalyticsGrid(stats = {}, data = {}) {
  return`
);

const misconductFn = fs.readFileSync(path.join(root, "scripts/_rev157_misconduct_panel.js"), "utf8");
dash = dash.replace(/function renderMisconductTrackPanel\(data = \{\}\) \{[\s\S]*?\n\}/, misconductFn.trim());

if (!dash.includes("function buildInstitutionPerformanceDonutPayload")) {
  const perfBlock = fs.readFileSync(path.join(root, "scripts/_rev157_performance_block.js"), "utf8");
  dash = dash.replace(
    /async function wireDashboardPerformanceYearSelect\(panel, scope = "institution"\) \{[\s\S]*?\n\}\nfunction getCurrentAcademicYear\(\) \{[\s\S]*?function renderPerformanceCardHeader\(selectedYear = ""\) \{[\s\S]*?\n\}/,
    perfBlock.trim()
  );
}

dash = dash.replace(
  `async function fetchDashboardSummary(scope = "institution", institutionOverride = 0) {
  const cacheKey = \`\${scope}:\${institutionOverride || 0}\`;
  const now = Date.now();
  if (
    dashboardSummaryCache.key === cacheKey &&
    dashboardSummaryCache.data &&
    now - dashboardSummaryCache.fetchedAt < DASHBOARD_SUMMARY_CACHE_MS
  ) {
    return dashboardSummaryCache.data;
  }
  let summaryUrl = \`/api/dashboard/summary?scope=\${encodeURIComponent(scope)}\`;
  if (isSuperSystemDeveloperPortal() && scope === "institution" && institutionOverride) {
    summaryUrl += \`&institution_id=\${encodeURIComponent(String(institutionOverride))}\`;
  }
  const data = await request(summaryUrl);
  dashboardSummaryCache.key = cacheKey;
  dashboardSummaryCache.fetchedAt = now;
  dashboardSummaryCache.data = data;
  return data;
}`,
  `async function fetchDashboardSummary(scope = "institution", institutionOverride = 0, academicYear = "", bypassCache = false) {
  const perfKey = JSON.stringify(getDashboardPerformanceQueryParams());
  const cacheKey = \`\${scope}:\${institutionOverride || 0}:\${academicYear || dashboardPerformanceAcademicYear || ""}:\${perfKey}\`;
  const now = Date.now();
  if (
    !bypassCache &&
    dashboardSummaryCache.key === cacheKey &&
    dashboardSummaryCache.data &&
    now - dashboardSummaryCache.fetchedAt < DASHBOARD_SUMMARY_CACHE_MS
  ) {
    return dashboardSummaryCache.data;
  }
  const summaryUrl = buildDashboardSummaryUrl(scope, institutionOverride, academicYear);
  const data = await request(summaryUrl);
  dashboardSummaryCache.key = cacheKey;
  dashboardSummaryCache.fetchedAt = now;
  dashboardSummaryCache.data = data;
  return data;
}`
);

dash = dash.replace(
  `function buildInstitutionPerformanceTrendChart(data = {}) {
  const perf = data.gradeExamPerformance || {};`,
  `function buildInstitutionPerformanceTrendChart(data = {}) {
  const trendRows = Array.isArray(data.performanceTrendByTerm) ? data.performanceTrendByTerm : [];
  if (trendRows.length) {
    return {
      labels: trendRows.map((row) => String(row.term_label || row.term || row.label || "-")),
      datasets: [
        {
          label: "Mean score",
          data: trendRows.map((row) => Number(row.mean_score ?? row.meanScore ?? 0)),
          borderColor: DASH_CHART_CYAN,
          backgroundColor: "rgba(34, 182, 255, 0.22)",
          fill: true,
          tension: 0.35,
          pointRadius: 3,
          pointBackgroundColor: DASH_CHART_CYAN,
          borderWidth: 2
        }
      ],
      placeholder: false
    };
  }
  const perf = data.gradeExamPerformance || {};`
);

dash = dash.replace(
  `  const analyticsEl = document.getElementById("dashboardAnalyticsPanel");
  if (analyticsEl) {
    analyticsEl.hidden = false;
    analyticsEl.innerHTML = renderDashboardAnalyticsSkeleton();
  }`,
  `  const analyticsEl = document.getElementById("dashboardAnalyticsPanel");
  if (analyticsEl && !silent) {
    analyticsEl.hidden = false;
    analyticsEl.innerHTML = renderDashboardAnalyticsSkeleton();
  } else if (analyticsEl && silent) {
    analyticsEl.hidden = false;
  }`
);

dash = dash.replace(
  `    let summaryUrl = \`/api/dashboard/summary?scope=\${encodeURIComponent(scope)}&academic_year=\${encodeURIComponent(year)}\`;
    if (isSuperSystemDeveloperPortal() && scope === "institution" && institutionOverride) {
      summaryUrl += \`&institution_id=\${encodeURIComponent(String(institutionOverride))}\`;
    }
    const data = await request(summaryUrl);`,
  `    const data = await fetchDashboardSummary(scope, institutionOverride, year, silent);`
);

dash = dash.replace(
  `    wireDashboardPerformanceYearSelect(perfCard, scope);`,
  `    wireDashboardPerformanceYearSelect(perfCard, scope, data);`
);

if (!dash.includes("misconduct-track")) {
  dash = dash.replace(
    `  "institutional-registers": [
    { id: "inst-reg-records", label: "Registers & Records", targetModule: "institutional-registers" }
  ],`,
    `  "institutional-registers": [
    { id: "inst-reg-records", label: "Registers & Records", targetModule: "institutional-registers" },
    { id: "misconduct-track", label: "Misconduct & Indiscipline Track", targetModule: "misconduct-track" }
  ],`
  );
}

if (!dash.includes('targetModule === "misconduct-track"')) {
  const hubFn = fs.readFileSync(path.join(root, "scripts/_rev157_misconduct_hub_route.js"), "utf8");
  dash = dash.replace(
    `  if (targetModule === "institutional-registers") return renderInstitutionalRegistersHub();`,
    `${hubFn.trim()}
  if (targetModule === "institutional-registers") return renderInstitutionalRegistersHub();`
  );
}

fs.writeFileSync(dashPath, dash);
console.log("Patched", dashPath, "→", BUNDLE);
