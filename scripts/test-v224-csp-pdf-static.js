#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

let failed = 0;
const ok = (m) => console.log(`  OK  ${m}`);
const bad = (m) => { console.error(` FAIL ${m}`); failed += 1; };

console.log("v224 CSP + PDF static checks\n");

const app = read("src/app.js");
if (!app.includes("'unsafe-inline'")) bad("CSP missing unsafe-inline for styles");
else ok("CSP allows inline styles");

const html = read("public/dashboard.html");
if (html.includes("<script>/*IMIS*/")) bad("dashboard.html still has inline boot script");
else ok("dashboard inline scripts externalized");
if (!html.includes("224-csp-pdf-fix")) bad("cache bust not v224");
else ok("cache bust v224");

const pipeline = read("public/js/imis-exam-workflow-pipeline.js");
if (!/function downloadPrintHtml[\s\S]*?downloadDocumentPdf/.test(pipeline)) {
  bad("downloadPrintHtml does not use downloadDocumentPdf");
} else ok("downloadPrintHtml generates PDF");

if (!pipeline.includes("rev744-csp-pdf-v224")) bad("exam workflow REV not bumped");
else ok("exam workflow REV v224");

console.log(failed ? `\n${failed} failed\n` : "\nAll checks passed\n");
process.exit(failed ? 1 : 0);
