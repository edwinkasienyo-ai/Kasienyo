#!/usr/bin/env node
/** One-shot: align all public cache-bust strings to rev631-unified-user-reg */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const REV = "631-unified-user-reg";
const REV_FULL = "rev631-unified-user-reg";
const OLD = [
  "626-username-uppercase",
  "627-login-monitor-audit",
  "630-dash-kpi-bio",
  "rev627-login-monitor-audit",
];

const files = [
  "public/dashboard.html",
  "public/dashboard.js",
  "public/index.html",
  "public/main.js",
  "public/resources.html",
  "public/js/modules/assessment-academic/aa-rev.js",
];

let total = 0;
for (const rel of files) {
  const fp = path.join(ROOT, rel);
  if (!fs.existsSync(fp)) continue;
  let text = fs.readFileSync(fp, "utf8");
  let n = 0;
  for (const o of OLD) {
    const re = new RegExp(o.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
    const c = (text.match(re) || []).length;
    if (c) {
      text = text.replace(re, REV);
      n += c;
    }
  }
  text = text.replace(
    /const CLIENT_UI_BUNDLE_ID = "rev631-unified-user-reg"/,
    `const CLIENT_UI_BUNDLE_ID = "${REV_FULL}"`
  );
  if (n) {
    fs.writeFileSync(fp, text);
    console.log(`${rel}: ${n} replacements`);
    total += n;
  }
}
console.log(`Done — ${total} cache-bust tokens updated to ${REV}`);
