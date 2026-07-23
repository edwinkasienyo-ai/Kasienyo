#!/usr/bin/env node
/**
 * v223 — Dashboard data resilience static checks (Rules 2, 4, 8).
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

let failed = 0;
const ok = (msg) => console.log(`  OK  ${msg}`);
const bad = (msg) => {
  console.error(` FAIL ${msg}`);
  failed += 1;
};

console.log("v223 dashboard data static checks\n");

const circuit = read("public/js/imis-http-circuit.js");
if (!circuit.includes("resetDashboard")) bad("imis-http-circuit.js missing resetDashboard");
else ok("resetDashboard exported");
if (!circuit.includes("isTransientFailure")) bad("imis-http-circuit.js missing isTransientFailure");
else ok("transient failure filter present");

const data = read("public/js/dashboard-data.js");
if ((data.match(/const GET_TIMEOUT_MS/g) || []).length !== 1) {
  bad("dashboard-data.js should declare GET_TIMEOUT_MS once");
} else ok("single GET_TIMEOUT_MS");
if (!data.includes("prepareDashboardLoad")) bad("prepareDashboardLoad missing");
else ok("prepareDashboardLoad exported");
if (!data.includes("recallDashboard")) bad("recallDashboard missing");
else ok("last-good recall present");
if (!data.includes("finalizeDashboardLoading")) bad("finalizeDashboardLoading missing");
else ok("finalizeDashboardLoading exported");
if (data.includes("Promise.race([\n          window.request")) bad("get() still uses double-timeout race");
else ok("get() uses request timeoutMs");

const inst = read("public/js/dashboard-institution.js");
if (!inst.includes("finalizeDashboardLoading")) bad("institution dashboard missing finalize");
else ok("institution loadAll finally clears loading");

const pipeline = read("public/js/imis-exam-workflow-pipeline.js");
if (pipeline.includes('buildMarksEntryFilterActionsPrimaryHtml') &&
    /buildMarksEntryFilterActionsPrimaryHtml[\s\S]*?data-wf-entry-save/.test(
      pipeline.slice(
        pipeline.indexOf("function buildMarksEntryFilterActionsPrimaryHtml"),
        pipeline.indexOf("function buildMarksEntryFilterActionsSecondaryHtml")
      )
    )) {
  bad("Save all still in primary toolbar");
} else ok("Save all removed from primary toolbar");
if (!/buildMarksEntryFilterActionsSecondaryHtml[\s\S]*?data-wf-entry-save/.test(pipeline)) {
  bad("Save all missing from secondary toolbar");
} else ok("Save all on secondary toolbar with Edit Marks");

const html = read("public/dashboard.html");
if (!html.includes("223-dashboard-data-fix")) bad("dashboard.html cache bust not v223");
else ok("cache bust v223");

console.log(failed ? `\n${failed} check(s) failed\n` : "\nAll checks passed\n");
process.exit(failed ? 1 : 0);
