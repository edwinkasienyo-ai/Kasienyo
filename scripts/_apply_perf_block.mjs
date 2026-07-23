import fs from "fs";
import path from "path";

const dashPath = path.join("public", "dashboard.js");
let dash = fs.readFileSync(dashPath, "utf8");
const perf = fs.readFileSync(path.join("scripts", "_rev157_performance_block.js"), "utf8");
const start = dash.indexOf("async function wireDashboardPerformanceYearSelect(panel, scope = \"institution\")");
const end = dash.indexOf("const DASHBOARD_SUMMARY_CACHE_MS", start);
if (start < 0 || end < 0) {
  console.error("markers not found", start, end);
  process.exit(1);
}
dash = dash.slice(0, start) + perf.trim() + "\n" + dash.slice(end);
fs.writeFileSync(dashPath, dash);
console.log("performance block applied");
