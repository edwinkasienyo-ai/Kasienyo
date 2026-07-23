#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

let failed = 0;
const ok = (m) => console.log(`  OK  ${m}`);
const bad = (m) => { console.error(` FAIL ${m}`); failed += 1; };

console.log("v225 nginx CSP + dashboard reload static checks\n");

const nginx = read("deploy/nginx-themis-production.conf");
if (!/style-src 'self' 'unsafe-inline'/.test(nginx)) {
  bad("nginx CSP missing unsafe-inline for style-src");
} else ok("nginx CSP allows inline styles");
if (!nginx.includes("worker-src 'self' blob:")) bad("nginx CSP missing worker-src blob:");
else ok("nginx CSP worker-src blob");

const html = read("public/dashboard.html");
if (!html.includes("225-nginx-csp-fix")) bad("cache bust not v225");
else ok("cache bust v225");

const inst = read("public/js/dashboard-institution.js");
if (!inst.includes("_mounted")) bad("institution dashboard missing _mounted guard");
else ok("institution dashboard skips re-render when mounted");

const loader = read("public/js/dashboard-loader.js");
if (!loader.includes("PANEL_REFRESH")) bad("dashboard-loader missing PANEL_REFRESH");
else ok("dashboard-loader soft refresh on poll");

console.log(failed ? `\n${failed} failed\n` : "\nAll checks passed\n");
process.exit(failed ? 1 : 0);
