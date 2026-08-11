"use strict";
/** CI gate: dashboard.html eager JS must stay under budget (Phase 1 guard). */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const MAX_EAGER_KB = Number(process.env.IMIS_MAX_EAGER_KB || 3600);

function measureEagerPayload() {
  const html = fs.readFileSync(path.join(ROOT, "public/dashboard.html"), "utf8");
  const stripped = html.replace(/<!--[\s\S]*?-->/g, "");
  const re = /script src="([^"]+)"/g;
  let m;
  let total = 0;
  let n = 0;
  const rows = [];
  while ((m = re.exec(stripped))) {
    const src = m[1].split("?")[0];
    const candidates = [
      path.join(ROOT, "public", src.replace(/^\//, "")),
      path.join(ROOT, src.replace(/^\//, ""))
    ];
    const hit = candidates.find((p) => fs.existsSync(p));
    if (hit) {
      const sz = fs.statSync(hit).size;
      total += sz;
      n += 1;
      rows.push({ src, kb: Math.round(sz / 1024) });
    }
  }
  return { n, totalKb: Math.round(total / 1024), rows };
}

const { n, totalKb, rows } = measureEagerPayload();
console.log(`Eager scripts: ${n}, total: ${totalKb} KB (budget ${MAX_EAGER_KB} KB)`);
if (totalKb > MAX_EAGER_KB) {
  console.error(`FAIL: Eager payload ${totalKb}KB exceeds ${MAX_EAGER_KB}KB budget.`);
  rows.sort((a, b) => b.kb - a.kb).slice(0, 10).forEach((r) => console.error(`  ${r.kb} KB ${r.src}`));
  process.exit(1);
}
console.log("OK: eager payload within budget.");
