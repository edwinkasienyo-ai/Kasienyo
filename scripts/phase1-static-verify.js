"use strict";
/** Phase 1 static verification — eager payload + HTML wiring (no login). */
const fs = require("fs");
const path = require("path");
const http = require("http");

const ROOT = path.join(__dirname, "..");
const BASE = "http://127.0.0.1:5080";
const html = fs.readFileSync(path.join(ROOT, "public/dashboard.html"), "utf8");

function parseActiveScriptSrcs(markup) {
  const srcs = [];
  const re = /<script\b([^>]*)>/gi;
  let m;
  while ((m = re.exec(markup))) {
    const attrs = m[1];
    if (/^\s*\/\//.test(attrs.trim()) || /<!--/.test(markup.slice(Math.max(0, m.index - 8), m.index))) continue;
    const srcMatch = attrs.match(/\bsrc=["']([^"']+)["']/i);
    if (!srcMatch) continue;
    const lineStart = markup.lastIndexOf("\n", m.index) + 1;
    const linePrefix = markup.slice(lineStart, m.index).trim();
    if (linePrefix.startsWith("<!--")) continue;
    srcs.push(srcMatch[1].split("?")[0]);
  }
  return srcs;
}

function headSize(urlPath) {
  return new Promise((resolve) => {
    const req = http.request(`${BASE}${urlPath}`, { method: "HEAD" }, (res) => {
      const len = Number(res.headers["content-length"] || 0);
      resolve(Number.isFinite(len) ? len : 0);
    });
    req.on("error", () => resolve(0));
    req.end();
  });
}

(async () => {
  const active = parseActiveScriptSrcs(html);
  const lazyCommented = (html.match(/LAZY-LOADED/g) || []).length;
  const hasLoader = html.includes("/js/module-loader.js");
  const examLazyInHtml = (html.match(/<!--\s*<script[^>]+imis-exam/gi) || []).length;

  let total = 0;
  const rows = [];
  for (const src of active) {
    const kb = Math.round((await headSize(src)) / 1024);
    total += kb;
    rows.push({ src, kb });
  }
  rows.sort((a, b) => b.kb - a.kb);

  const examOnEager = active.filter((s) => /imis-exam|exam-v2|html2pdf|imis-merit-list|imis-marks-entry-wizard|imis-exam-workflow/i.test(s));
  const chartOnEager = active.filter((s) => /chart\.umd/i.test(s));

  console.log(JSON.stringify({
    activeScriptCount: active.length,
    lazyCommentMarkers: lazyCommented,
    examTagsStillEager: examOnEager,
    chartStillEager: chartOnEager,
    hasModuleLoader: hasLoader,
    commentedExamBlocks: examLazyInHtml,
    eagerTotalKb: total,
    top5: rows.slice(0, 5)
  }, null, 2));
})();
