"use strict";
const fs = require("fs");
const html = fs.readFileSync("public/dashboard.html", "utf8");
const stripped = html.replace(/<!--[\s\S]*?-->/g, "");
const re = /script src="([^"]+)"/g;
let m;
let total = 0;
let n = 0;
const rows = [];
while ((m = re.exec(stripped))) {
  const src = m[1].split("?")[0];
  const candidates = ["public" + src, src.replace(/^\//, "")];
  const hit = candidates.find((p) => fs.existsSync(p));
  if (hit) {
    const sz = fs.statSync(hit).size;
    total += sz;
    n += 1;
    rows.push({ src, kb: Math.round(sz / 1024) });
  }
}
rows.sort((a, b) => b.kb - a.kb);
console.log("active_script_tags", n);
console.log("eager_total_kb", Math.round(total / 1024));
console.log("top10");
rows.slice(0, 10).forEach((r) => console.log(r.kb + " KB", r.src));
