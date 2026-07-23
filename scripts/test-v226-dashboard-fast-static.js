#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

let failed = 0;
const ok = (m) => console.log(`  OK  ${m}`);
const bad = (m) => { console.error(` FAIL ${m}`); failed += 1; };

console.log("v226 dashboard fast-load static checks\n");

const data = read("public/js/dashboard-data.js");
if (!data.includes("swrDashboardGet")) bad("missing swrDashboardGet");
else ok("stale-while-revalidate helper");

const inst = read("public/js/dashboard-institution.js");
if (!inst.includes("deferHeavy: true")) bad("institution init missing deferHeavy");
else ok("phased heavy load");
if (!inst.includes("_paintCachedKpis")) bad("missing cache paint");
else ok("instant cache KPI paint");

const dash = read("public/dashboard.js");
if (dash.includes("void IMIS_DASHBOARD_LOADER.load();\n    window.setTimeout")) bad("duplicate boot load still present");
else ok("no duplicate boot load");

if (!read("public/dashboard.html").includes("226-dashboard-fast")) bad("cache bust not v226");
else ok("cache bust v226");

console.log(failed ? `\n${failed} failed\n` : "\nAll checks passed\n");
process.exit(failed ? 1 : 0);
