"use strict";
/** Verify EXAM_SCRIPTS in module-loader matches pre-lazy-split dashboard.html order. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const backup = fs.readFileSync(path.join(ROOT, "public/dashboard.html.pre-lazy-split"), "utf8");
const loaderSrc = fs.readFileSync(path.join(ROOT, "public/js/module-loader.js"), "utf8");

const examRe = /<script\s+src="(\/js\/imis-exam[^"]+|\/js\/exam-v2[^"]+|\/js\/imis-merit[^"]+|\/js\/imis-marks-entry[^"]+|\/js\/vendor\/html2pdf[^"]+)"/gi;
const fromBackup = [];
let m;
while ((m = examRe.exec(backup))) fromBackup.push(m[1].split("?")[0]);

const dom = { head: { appendChild() {} }, addEventListener() {} };
const window = {
  location: { search: "" },
  localStorage: { getItem: () => null, setItem() {} },
  addEventListener: dom.addEventListener.bind(dom),
  document: dom
};
vm.runInNewContext(loaderSrc, { window, document: dom });
const fromLoader = window.IMIS_MODULE_LOADER.EXAM_SCRIPTS.map((s) => s.split("?")[0]);

const missing = fromBackup.filter((s) => !fromLoader.includes(s));
const extra = fromLoader.filter((s) => !fromBackup.includes(s));
const orderOk = fromBackup.every((s, i) => fromLoader[i] === s);

console.log(JSON.stringify({
  backupCount: fromBackup.length,
  loaderCount: fromLoader.length,
  orderMatches: orderOk,
  missingInLoader: missing,
  extraInLoader: extra
}, null, 2));

if (missing.length || extra.length || !orderOk) process.exit(1);
