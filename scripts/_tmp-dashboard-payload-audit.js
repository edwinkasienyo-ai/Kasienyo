"use strict";
const fs = require("fs");
const path = require("path");

const html = fs.readFileSync("public/dashboard.html", "utf8");
const re = /script src="([^"]+)"/g;
let m;
let total = 0;
let n = 0;
const rows = [];
while ((m = re.exec(html))) {
  const src = m[1].split("?")[0];
  const candidates = [
    path.join("public", src.replace(/^\//, "")),
    src.replace(/^\//, "")
  ];
  const hit = candidates.find((p) => fs.existsSync(p));
  if (hit) {
    const sz = fs.statSync(hit).size;
    total += sz;
    n += 1;
    rows.push({ src, kb: Math.round(sz / 1024) });
  } else {
    rows.push({ src, kb: null });
  }
}
rows.sort((a, b) => (b.kb || 0) - (a.kb || 0));
console.log("script_tags", n);
console.log("total_upfront_kb", Math.round(total / 1024));
console.log("top15");
rows.slice(0, 15).forEach((r) => console.log(`${r.kb ?? "?"} KB  ${r.src}`));
