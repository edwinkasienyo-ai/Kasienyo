import fs from "fs";
import path from "path";

const root = path.resolve(".");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

const chartBlock = read("tmp-full-77c0.txt")
  .replace(/function mountDonutPanel[\s\S]*?applyDonutSwatchColors\(host\);\s*}/, `function mountDonutPanel(host, segments = [], legendItems = []) {
  if (!host) return;
  host.innerHTML = renderDonutPanel(segments, legendItems);
}`)
  .replace(/function normalizeGradeKey[\s\S]*$/, "");

const kpiBlock = read("tmp-buildPerformanceDonutPayload.txt");
const mixBlock = read("tmp-buildEnterpriseMixItems.txt");
const misconductBlock = read("tmp-full-98f1.txt") + "\n\n" + read("tmp-misconduct-full.txt");
const perfWire = read("tmp-patch-f734.txt");

const missing = [mixBlock, kpiBlock, chartBlock, misconductBlock, perfWire].join("\n\n");

const dashPath = path.join(root, "public/dashboard.js");
let dash = fs.readFileSync(dashPath, "utf8");

const insertBefore = "function getCurrentAcademicYear() {";
if (!dash.includes("function buildEnterpriseMixItems")) {
  dash = dash.replace(insertBefore, missing + "\n" + insertBefore);
}

// Remove duplicate old loadDashboard
const dupStart = dash.indexOf("async function loadDashboard(options = {}) {\n  const { silent = false, skipAutoRefresh = false } = options;\n  currentModule = \"dashboard\";");
const firstLoad = dash.indexOf("async function loadDashboard(options = {}) {\n  const { silent = false, skipAutoRefresh = false } = options;\n  const scope = resolveDashboardScope");
if (dupStart >= 0 && firstLoad >= 0 && dupStart !== firstLoad) {
  const dupEnd = dash.indexOf("async function loadParentOrBomResults()", dupStart);
  dash = dash.slice(0, dupStart) + dash.slice(dupEnd);
}

// Fix startDashboardAutoRefresh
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

// Fix openModule
dash = dash.replace(
  `  if (targetModule === "dashboard-enterprise" || targetModule === "dashboard-institution" || targetModule === "dashboard") {
    return loadDashboard();
  }`,
  `  if (targetModule === "dashboard-enterprise") return loadDashboard({ scope: "enterprise", ...options });
  if (targetModule === "dashboard-institution") return loadDashboard({ scope: "institution", ...options });
  if (targetModule === "dashboard") return loadDashboard(options);`
);

// Simplify wireDashboardPerformanceYearSelect fetch
dash = dash.replace(
  "const data = await fetchDashboardSummary(scope, institutionOverride, year, true);",
  `const yearParam = encodeURIComponent(year);
      let url = \`/api/dashboard/summary?scope=\${encodeURIComponent(scope)}&academic_year=\${yearParam}\`;
      if (isSuperSystemDeveloperPortal() && scope === "institution" && institutionOverride) {
        url += \`&institution_id=\${encodeURIComponent(String(institutionOverride))}\`;
      }
      const data = await request(url);
      dashboardSummaryCache.key = "";
      dashboardSummaryCache.data = data;`
);
dash = dash.replace(
  "const performance = buildInstitutionPerformanceDonutPayload(data);",
  "const performance = buildPerformanceDonutPayload(data, scope);"
);

fs.writeFileSync(dashPath, dash);
console.log("Fixed missing functions and duplicates");
