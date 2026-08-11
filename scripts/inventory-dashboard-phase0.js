"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const dashboardJs = fs.readFileSync(path.join(ROOT, "public/dashboard.js"), "utf8");
const dashboardHtml = fs.readFileSync(path.join(ROOT, "public/dashboard.html"), "utf8");
const lines = dashboardJs.split(/\n/);

function kb(filePath) {
  try {
    return Math.round(fs.statSync(filePath).size / 1024);
  } catch (_) {
    return null;
  }
}

function resolvePublicScript(src) {
  const clean = src.split("?")[0].replace(/^\//, "");
  const candidates = [
    path.join(ROOT, "public", clean),
    path.join(ROOT, clean)
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

// --- 0a: openModule + module targets ---
const openModuleDef = lines.findIndex((l) => /^async function openModule\s*\(/.test(l));
const moduleKeyByIdLine = lines.findIndex((l) => /MODULE_KEY_BY_ID\s*=/.test(l));
const moduleConfigsLine = lines.findIndex((l) => /moduleConfigs\s*=/.test(l));

const renderFns = [];
const renderRe = /^(async )?function (render[A-Za-z0-9_]+)\s*\(/;
lines.forEach((line, i) => {
  const m = line.match(renderRe);
  if (m) renderFns.push({ name: m[2], line: i + 1 });
});

// openModule body: find targetModule comparisons and render* calls
const openModuleStart = openModuleDef >= 0 ? openModuleDef : 28844;
let openModuleEnd = lines.length;
for (let i = openModuleStart + 1; i < lines.length; i++) {
  if (/^async function \w+\(/.test(lines[i]) && !lines[i].includes("openModule")) {
    openModuleEnd = i;
    break;
  }
}
const openModuleBody = lines.slice(openModuleStart, openModuleEnd).join("\n");

const targetEq = [...openModuleBody.matchAll(/targetModule\s*===\s*["']([^"']+)["']/g)].map((m) => m[1]);
const currentModuleEq = [...openModuleBody.matchAll(/currentModule\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]);
const renderCalls = [...openModuleBody.matchAll(/await?\s*(render[A-Za-z0-9_]+)\s*\(/g)].map((m) => m[1]);
const moduleConfigRefs = [...openModuleBody.matchAll(/moduleConfigs\[["']([^"']+)["']\]/g)].map((m) => m[1]);

// moduleConfigs keys
let moduleConfigKeys = [];
const mcStart = moduleConfigsLine >= 0 ? moduleConfigsLine : -1;
if (mcStart >= 0) {
  for (let i = mcStart; i < Math.min(mcStart + 8000, lines.length); i++) {
    const m = lines[i].match(/^\s{2}["']([^"']+)["']\s*:\s*\{/);
    if (m) moduleConfigKeys.push(m[1]);
    if (i > mcStart + 50 && /^\};\s*$/.test(lines[i]) && moduleConfigKeys.length) break;
  }
}

// Group render functions by domain heuristic
function domainForRender(name) {
  const n = name.toLowerCase();
  if (/exam|merit|marks|cbc|curriculum|assessment|zonal|ocr|question/.test(n)) return "exam";
  if (/finance|fee|payment|invoice/.test(n)) return "finance";
  if (/admission|learner|enrol/.test(n)) return "admission";
  if (/staff|teacher|hr|workforce|leave|appraisal/.test(n)) return "staff-hr";
  if (/attendance|lesson/.test(n)) return "attendance";
  if (/security|access|auth|credential|audit/.test(n)) return "security";
  if (/biometric|photo|camera/.test(n)) return "biometric";
  if (/communication|sms|announce|comms/.test(n)) return "communication";
  if (/dashboard|portal|enterprise|institution/.test(n)) return "dashboard-shell";
  if (/template|document|letterhead/.test(n)) return "templates";
  if (/vacanc|procurement|library|hostel|laboratory|ict/.test(n)) return "operations";
  return "misc";
}

const renderByDomain = {};
renderFns.forEach((r) => {
  const d = domainForRender(r.name);
  if (!renderByDomain[d]) renderByDomain[d] = [];
  renderByDomain[d].push(r);
});

// --- 0b: scripts ---
const scriptRe = /script src="([^"]+)"/g;
const scripts = [];
let sm;
while ((sm = scriptRe.exec(dashboardHtml))) {
  const src = sm[1];
  const clean = src.split("?")[0];
  const abs = resolvePublicScript(clean);
  const sizeKb = abs ? kb(abs) : null;
  const lower = clean.toLowerCase();
  const examRelated =
    /imis-exam|exam-v2|imis-merit|marks-entry|ocr-upload|html2pdf|exam-workflow|exam-engine|exam-planning|exam-registration|exam-creation|exam-marking|exam-results|exam-cbc|exam-analytics|exam-ai|exam-comm|exam-archives|exam-dashboard|exam-command|exam-script|exam-module|exam-nav|exam-workspace|exam-academic|exam-foundation|exam-universal|exam-functional|exam-dedicated|exam-enterprise|exam-layout|exam-charts|exam-curriculum|exam-event|exam-boundary|merit-grade|vendor\/chart|modules\/examinations/.test(
      lower
    );
  const coreRelated =
    /dashboard\.js|dashboard-data|dashboard-institution|phase1-shell|phase2-shell|imis-frontend-guard|imis-browser-polyfill|imis-dashboard-asset-rev|module-loader|imis-nav-compact|imis-desktop-parity|imis-phase|imis-extensions|imis-sw-unregister/.test(
      lower
    ) || (lower.includes("dashboard") && !examRelated);
  scripts.push({
    src: clean,
    kb: sizeKb,
    category: examRelated ? "exam-lazy" : coreRelated ? "core-eager" : "hub-defer"
  });
}

// --- 0c: globals in dashboard.js + imis-exam-*.js ---
const globalRe = /window\.(IMIS_[A-Z0-9_]+|imis[A-Za-z0-9_]*)/g;
const globalsMap = new Map();

function scanGlobals(fileRel, content) {
  const fileLines = content.split(/\n/);
  fileLines.forEach((line, i) => {
    let m;
    const re = new RegExp(globalRe.source, "g");
    while ((m = re.exec(line))) {
      const name = m[1];
      if (!globalsMap.has(name)) globalsMap.set(name, { writes: [], reads: [] });
      const entry = globalsMap.get(name);
      const isWrite = /=/.test(line.split(m[0])[0] + m[0]) || /\.mount\s*=|\.wf\s*=/.test(line);
      const rec = { file: fileRel, line: i + 1, code: line.trim().slice(0, 120) };
      if (isWrite && (line.includes(`${name} =`) || line.includes(`${name}=`))) entry.writes.push(rec);
      else entry.reads.push(rec);
    }
  });
}

scanGlobals("public/dashboard.js", dashboardJs);
const examGlob = fs.readdirSync(path.join(ROOT, "public/js")).filter((f) => /^imis-exam-/.test(f));
examGlob.forEach((f) => {
  scanGlobals(`public/js/${f}`, fs.readFileSync(path.join(ROOT, "public/js", f), "utf8"));
});

// --- output report ---
const report = [];
report.push("# PHASE 0 INVENTORY REPORT");
report.push("");
report.push("## 0a — openModule & module targets");
report.push(`- \`openModule()\` definition: line ${openModuleStart + 1}`);
report.push(`- \`openModule()\` body ends ~line ${openModuleEnd}`);
report.push(`- \`render*\` functions: ${renderFns.length}`);
report.push(`- \`moduleConfigs\` keys found: ${moduleConfigKeys.length}`);
report.push(`- \`targetModule ===\` literals in openModule: ${[...new Set(targetEq)].length}`);
report.push(`- \`render*\` calls inside openModule: ${[...new Set(renderCalls)].length}`);
report.push("");
report.push("### Render functions by domain (line ranges = first line of each function)");
Object.keys(renderByDomain)
  .sort()
  .forEach((domain) => {
    const group = renderByDomain[domain];
    const first = group[0].line;
    const last = group[group.length - 1].line;
    report.push(`\n**${domain}** (${group.length} functions, approx lines ${first}–${last})`);
    group.forEach((r) => report.push(`  - ${r.name} @ line ${r.line}`));
  });

report.push("\n### targetModule literals in openModule()");
[...new Set(targetEq)].sort().forEach((t) => report.push(`  - ${t}`));

report.push("\n### moduleConfigs keys (CRUD modules)");
moduleConfigKeys.sort().forEach((k) => report.push(`  - ${k}`));

report.push("\n## 0b — dashboard.html scripts");
const totalKb = scripts.reduce((s, r) => s + (r.kb || 0), 0);
const examKb = scripts.filter((r) => r.category === "exam-lazy").reduce((s, r) => s + (r.kb || 0), 0);
const coreKb = scripts.filter((r) => r.category === "core-eager").reduce((s, r) => s + (r.kb || 0), 0);
const hubKb = scripts.filter((r) => r.category === "hub-defer").reduce((s, r) => s + (r.kb || 0), 0);
report.push(`- Script tags: ${scripts.length}`);
report.push(`- Total known JS: **${totalKb} KB (~${(totalKb / 1024).toFixed(1)} MB)**`);
report.push(`- Exam-lazy candidates: **${examKb} KB** (${scripts.filter((r) => r.category === "exam-lazy").length} files)`);
report.push(`- Core-eager: **${coreKb} KB** (${scripts.filter((r) => r.category === "core-eager").length} files)`);
report.push(`- Hub/other defer: **${hubKb} KB** (${scripts.filter((r) => r.category === "hub-defer").length} files)`);
report.push("");
report.push("| KB | Category | Script |");
report.push("|----:|----------|--------|");
scripts
  .slice()
  .sort((a, b) => (b.kb || 0) - (a.kb || 0))
  .forEach((r) => report.push(`| ${r.kb ?? "?"} | ${r.category} | ${r.src} |`));

report.push("\n## 0c — window.IMIS_* / window.imis* globals");
report.push(`- Unique global names: **${globalsMap.size}**`);
report.push("");
const sortedGlobals = [...globalsMap.keys()].sort();
sortedGlobals.forEach((name) => {
  const e = globalsMap.get(name);
  report.push(`### ${name}`);
  report.push(`  - reads: ${e.reads.length}, writes: ${e.writes.length}`);
  if (e.writes.length) {
    report.push("  - write sites:");
    e.writes.slice(0, 5).forEach((w) => report.push(`    - ${w.file}:${w.line}`));
  }
  const readFiles = [...new Set(e.reads.map((r) => r.file))];
  report.push(`  - read from: ${readFiles.slice(0, 8).join(", ")}${readFiles.length > 8 ? "…" : ""}`);
});

report.push("\n## 0d — Baseline (computed; confirm in browser Network tab)");
report.push(`- **Computed upfront JS (all script tags): ${totalKb} KB (~${(totalKb / 1024).toFixed(2)} MB)**`);
report.push(`- **Non-exam baseline after Phase 1 (estimate): ~${totalKb - examKb} KB (~${((totalKb - examKb) / 1024).toFixed(2)} MB)**`);
report.push("- Manual browser check still required: DevTools → Network → disable cache → load `/dashboard.html` → sum JS transferred + note DOMContentLoaded / LCP.");

const outPath = path.join(ROOT, "reports/dashboard-phase0-inventory.md");
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, report.join("\n"), "utf8");
console.log("Wrote", outPath);
console.log("Scripts:", scripts.length, "Total KB:", totalKb, "Exam-lazy KB:", examKb);
console.log("Render functions:", renderFns.length, "Globals:", globalsMap.size);
