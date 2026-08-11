#!/usr/bin/env node
/** Align public cache-bust + bundle id to rev632-dash-gov-security */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const REV_SHORT = "632-dash-gov-security";
const REV_FULL = "rev632-dash-gov-security";
const OLD_PATTERNS = [
  "631-unified-user-reg",
  "rev631-unified-user-reg",
  "626-username-uppercase",
  "627-login-monitor-audit",
  "630-dash-kpi-bio"
];

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name);
    const st = fs.statSync(fp);
    if (st.isDirectory()) {
      if (name === "node_modules" || name === ".git") continue;
      walk(fp, acc);
    } else if (/\.(html|js|css|json)$/i.test(name)) {
      acc.push(fp);
    }
  }
  return acc;
}

const targets = [
  ...walk(path.join(ROOT, "public")),
  path.join(ROOT, "routes", "dashboard-api.js"),
  path.join(ROOT, "public", "dashboard.js")
].filter((fp, i, arr) => fs.existsSync(fp) && arr.indexOf(fp) === i);

let total = 0;
for (const fp of targets) {
  let text = fs.readFileSync(fp, "utf8");
  let n = 0;
  for (const old of OLD_PATTERNS) {
    const re = new RegExp(old.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
    const hits = (text.match(re) || []).length;
    if (hits) {
      text = text.replace(re, old.startsWith("rev") ? REV_FULL : REV_SHORT);
      n += hits;
    }
  }
  if (fp.endsWith("dashboard.js") && !text.includes(`CLIENT_UI_BUNDLE_ID = "${REV_FULL}"`)) {
    text = text.replace(
      /const CLIENT_UI_BUNDLE_ID = "[^"]+"/,
      `const CLIENT_UI_BUNDLE_ID = "${REV_FULL}"`
    );
    n += 1;
  }
  if (fp.endsWith("dashboard-api.js")) {
    text = text.replace(/^const REV = "[^"]+";/m, `const REV = "${REV_FULL}";`);
  }
  if (n) {
    fs.writeFileSync(fp, text);
    console.log(`${path.relative(ROOT, fp)}: ${n}`);
    total += n;
  }
}
console.log(`Done — ${total} tokens → ${REV_FULL}`);
