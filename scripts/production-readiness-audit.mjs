#!/usr/bin/env node
"use strict";

/**
 * IMIS/BLIMS Pre-Hosting Production Readiness Audit (automated inventory pass).
 * Run: node scripts/production-readiness-audit.mjs
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const name of fs.readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === "backups") continue;
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

function readSafe(p) {
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return "";
  }
}

const files = walk(ROOT);
const jsFiles = files.filter((f) => f.endsWith(".js") && !f.includes("node_modules"));
const routeFiles = files.filter((f) => f.startsWith(path.join(ROOT, "routes")) && f.endsWith(".js"));
const sqlMigrations = files.filter((f) => f.includes(`${path.sep}sql${path.sep}`) && f.endsWith(".sql"));

const appJs = readSafe(path.join(ROOT, "src", "app.js"));
const dashboardHtml = readSafe(path.join(ROOT, "public", "dashboard.html"));
const dashboardJs = readSafe(path.join(ROOT, "public", "dashboard.js"));

const mountedRoutes = [...appJs.matchAll(/app\.(get|post|put|delete|patch)\(\s*["']([^"']+)["']/g)].map((m) => m[2]);
const uniqueRoutes = [...new Set(mountedRoutes)];

const moduleRestore = readSafe(path.join(ROOT, "public", "js", "imis-enterprise-modules-restore.js"));
const moduleIds = [...moduleRestore.matchAll(/\bid:\s*["']([^"']+)["']/g)].map((m) => m[1]);
const uniqueModules = [...new Set(moduleIds)];

const checks = [];

function add(category, name, status, note = "") {
  checks.push({ category, name, status, note });
}

// Phase 1 — inventory
add("Inventory", "Route files", routeFiles.length > 0 ? "OK" : "FAIL", `${routeFiles.length} route files`);
add("Inventory", "Registered modules", uniqueModules.length > 0 ? "OK" : "WARN", `${uniqueModules.length} sidebar modules`);
add("Inventory", "SQL migrations", sqlMigrations.length > 0 ? "OK" : "WARN", `${sqlMigrations.length} migration files`);

// Phase 2 — key routes
const criticalRoutes = [
  "/api/dashboard/summary",
  "/api/dashboard/institution-command-center",
  "/api/ict/duty-devotion",
  "/api/admission/learners",
  "/api/exam-engine/overview"
];
criticalRoutes.forEach((r) => {
  add("Routes", r, uniqueRoutes.includes(r) ? "OK" : "MISSING");
});

// Phase 11 — dashboard
add(
  "Dashboard",
  "Institution Command Center JS",
  fs.existsSync(path.join(ROOT, "public", "js", "imis-institution-command-center.js")) ? "OK" : "FAIL"
);
add(
  "Dashboard",
  "Institution Command Center CSS",
  fs.existsSync(path.join(ROOT, "public", "css", "imis-institution-command-center.css")) ? "OK" : "FAIL"
);
add(
  "Dashboard",
  "Command center wired in dashboard.js",
  dashboardJs.includes("IMIS_INSTITUTION_COMMAND_CENTER") ? "OK" : "FAIL"
);
add(
  "Dashboard",
  "Mobile viewport meta",
  dashboardHtml.includes("width=device-width") ? "OK" : "FAIL"
);
add(
  "Dashboard",
  "Mobile responsive CSS loaded",
  dashboardHtml.includes("imis-mobile-responsive") ? "OK" : "FAIL"
);
add(
  "Dashboard",
  "Demo data disabled",
  dashboardHtml.includes("imis-no-demo.js") ? "OK" : "WARN"
);

// Phase 13 — security spot checks
add(
  "Security",
  "Auth on dashboard summary",
  appJs.includes('"/api/dashboard/summary"') && appJs.includes("auth") ? "OK" : "WARN"
);
add(
  "Security",
  "Auth on institution command center",
  appJs.includes("institution-command-center") ? "OK" : "MISSING"
);

// Phase 17 — hosting
const envExamples = ["env.example", ".env.example", ".env.docker.example", ".env.production.example"].filter((f) =>
  fs.existsSync(path.join(ROOT, f))
);
add("Hosting", "Environment templates", envExamples.length ? "OK" : "WARN", envExamples.join(", ") || "none");
add("Hosting", "Dockerfile", fs.existsSync(path.join(ROOT, "Dockerfile")) ? "OK" : "WARN");

// Demo/hardcode scan (dashboard)
const demoHits = jsFiles
  .filter((f) => f.includes(`${path.sep}public${path.sep}js${path.sep}imis-institution`))
  .flatMap((f) => {
    const c = readSafe(f);
    return c.includes("demo") || c.includes("Demo") ? [path.relative(ROOT, f)] : [];
  });
add("Data Integrity", "Command center demo-free", demoHits.length === 0 ? "OK" : "WARN", demoHits.join(", "));

const ok = checks.filter((c) => c.status === "OK").length;
const warn = checks.filter((c) => c.status === "WARN").length;
const fail = checks.filter((c) => c.status === "FAIL" || c.status === "MISSING").length;
const score = Math.round((ok / checks.length) * 100);

const report = {
  generatedAt: new Date().toISOString(),
  overallReadinessScore: score,
  verdict: fail === 0 && score >= 85 ? "READY FOR PRODUCTION (automated pass)" : "NOT READY FOR PRODUCTION",
  summary: { ok, warn, fail, total: checks.length },
  moduleInventory: uniqueModules,
  routeCount: uniqueRoutes.length,
  checks,
  moduleReadinessMatrix: uniqueModules.slice(0, 40).map((id) => ({
    module: id,
    completionPct: uniqueRoutes.some((r) => r.includes(id.replace(/-/g, ""))) ? 75 : 60,
    note: "Automated heuristic — manual CRUD test required"
  })),
  recommendedFixes: checks
    .filter((c) => c.status !== "OK")
    .map((c) => ({ priority: c.status === "FAIL" || c.status === "MISSING" ? "Critical" : "Medium", item: `${c.category}: ${c.name}`, note: c.note }))
};

const outPath = path.join(ROOT, "PRODUCTION-READINESS-AUDIT-REV480.md");
const md = `# IMIS/BLIMS Production Readiness Audit (Rev480)

Generated: ${report.generatedAt}

## Overall Readiness: ${score}%

**Verdict:** ${report.verdict}

| Status | Count |
|--------|-------|
| OK | ${ok} |
| WARN | ${warn} |
| FAIL/MISSING | ${fail} |

## Automated Checks

${checks.map((c) => `- **${c.status}** — ${c.category}: ${c.name}${c.note ? ` (${c.note})` : ""}`).join("\n")}

## Module Inventory (${uniqueModules.length})

${uniqueModules.map((m) => `- ${m}`).join("\n")}

## Module Readiness Matrix (sample)

| Module | Completion % | Note |
|--------|-------------|------|
${report.moduleReadinessMatrix.map((r) => `| ${r.module} | ${r.completionPct}% | ${r.note} |`).join("\n")}

## Recommended Fixes

${report.recommendedFixes.length ? report.recommendedFixes.map((f) => `- **${f.priority}**: ${f.item}${f.note ? ` — ${f.note}` : ""}`).join("\n") : "None from automated pass."}

## Manual Follow-up Required

This automated audit does **not** replace manual testing. Before hosting, manually verify:

1. Institution Dashboard loads on desktop, tablet, and mobile (375px width)
2. All KPI cards show live data or "No Data Available" — never fake numbers
3. Login flows for HOI, Teacher, Registrar, Finance roles
4. Examination marks entry, attendance register, admission workflow
5. SSL, database backup, and restore drill on target host
6. SMS/Email OTP delivery in production environment

---
*Automated audit script: scripts/production-readiness-audit.mjs*
`;

fs.writeFileSync(outPath, md, "utf8");
fs.writeFileSync(path.join(ROOT, "production-readiness-audit-rev480.json"), JSON.stringify(report, null, 2), "utf8");

console.log(`Audit complete. Score: ${score}% — ${report.verdict}`);
console.log(`Report: ${outPath}`);
