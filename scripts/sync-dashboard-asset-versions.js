"use strict";

/**
 * Keeps dashboard.html ?v= query strings in sync with dashboard.js bundle id.
 * Run: npm run dev:sync-assets
 */
const fs = require("fs");
const path = require("path");

const root = process.cwd();
const jsPath = path.join(root, "public", "dashboard.js");
const htmlPath = path.join(root, "public", "dashboard.html");

const js = fs.readFileSync(jsPath, "utf8");
const revMatch = js.match(/CLIENT_UI_BUNDLE_ID\s*=\s*"([^"]+)"/);
const rev = revMatch ? revMatch[1] : "rev000";
const v = rev.replace(/^rev/i, "");

let html = fs.readFileSync(htmlPath, "utf8");
html = html.replace(/(\.(?:js|css)\?v=)[^"'&\s]+/g, `$1${v}`);
html = html.replace(
  /(<span id="dashboardFooterBuildChip"[^>]*>)[^<]*/,
  `$1${rev}`
);
fs.writeFileSync(htmlPath, html, "utf8");
console.log(`Synced dashboard.html asset ?v=${v} and footer chip to ${rev}`);
