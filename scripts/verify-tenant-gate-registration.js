#!/usr/bin/env node
"use strict";
/**
 * Fails if tenant-scoped API routes are registered without platform tenant gate coverage.
 * Run: node scripts/verify-tenant-gate-registration.js
 */
const fs = require("fs");
const path = require("path");
const {
  TENANT_SCOPED_API_PREFIXES,
  TENANT_GATE_EXEMPT_PREFIXES,
  isTenantScopedPath
} = require("../src/middleware/tenantGate");

const ROOT = path.join(__dirname, "..");

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const name of fs.readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const full = path.join(dir, name);
    try {
      if (fs.statSync(full).isDirectory()) walk(full, acc);
      else if (/\.js$/.test(name)) acc.push(full);
    } catch (_) { /* skip */ }
  }
  return acc;
}

const DISCOVERY_METHOD = {
  description: "Static regex scan of routes/ and src/ for Express route registrations",
  patterns: [
    "app.(get|post|put|patch|delete)('/api/...')",
    "router.(get|post|put|patch|delete)('/api/...')",
    "app.use('/api/...', middleware)"
  ],
  exempt_prefixes: TENANT_GATE_EXEMPT_PREFIXES,
  tenant_prefixes: TENANT_SCOPED_API_PREFIXES
};

function extractApiRoutes(file) {
  const content = fs.readFileSync(file, "utf8");
  const rel = path.relative(ROOT, file);
  const routes = [];
  const patterns = [
    /(?:app|router)\.(?:get|post|put|patch|delete)\s*\(\s*["'`](\/api\/[^"'`]+)["'`]/g,
    /(?:app|router)\.use\s*\(\s*["'`](\/api\/[^"'`]+)["'`]/g
  ];
  patterns.forEach((re) => {
    let m;
    while ((m = re.exec(content))) {
      routes.push({ file: rel, path: m[1].split("?")[0], kind: re.source.includes("use") ? "mount" : "route" });
    }
  });
  return routes;
}

function isCovered(routePath) {
  if (!isTenantScopedPath(routePath)) return true;
  return TENANT_SCOPED_API_PREFIXES.some(
    (prefix) => routePath === prefix || routePath.startsWith(`${prefix}/`)
  );
}

function main() {
  const files = walk(path.join(ROOT, "routes")).concat(walk(path.join(ROOT, "src")));
  const uncovered = [];
  const tenantRoutes = [];

  files.forEach((file) => {
    if (/backups[\\/]/i.test(file)) return;
    extractApiRoutes(file).forEach((route) => {
      if (!route.path.startsWith("/api/")) return;
      if (TENANT_GATE_EXEMPT_PREFIXES.some((p) => route.path.startsWith(p))) return;
      if (isTenantScopedPath(route.path)) {
        tenantRoutes.push(route);
        if (!isCovered(route.path)) uncovered.push(route);
      }
    });
  });

  const byFile = {};
  tenantRoutes.forEach((r) => {
    if (!byFile[r.file]) byFile[r.file] = 0;
    byFile[r.file] += 1;
  });

  const report = {
    generated_at: new Date().toISOString(),
    discovery_method: DISCOVERY_METHOD,
    tenant_gate_prefixes: TENANT_SCOPED_API_PREFIXES.length,
    tenant_routes_discovered: tenantRoutes.length,
    tenant_routes_by_file: byFile,
    uncovered_routes: uncovered,
    ok: uncovered.length === 0
  };

  const outPath = path.join(__dirname, "reports", "tenant-gate-registration.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

  if (!report.ok) {
    console.error("Tenant gate registration gaps:");
    uncovered.slice(0, 20).forEach((r) => console.error(` - ${r.path} (${r.file})`));
    process.exit(1);
  }
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

main();
