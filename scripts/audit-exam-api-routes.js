#!/usr/bin/env node
"use strict";

/**
 * Audit exam-related client API calls vs server route mounts.
 * Usage: node scripts/audit-exam-api-routes.js
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

const CLIENT_GLOBS = [
  "public/js/imis-exam-workflow-pipeline.js",
  "public/js/imis-merit-list-report.js",
  "public/js/imis-exam-engine.js",
  "public/js/imis-exam-planning-curriculum-database.js",
  "public/js/imis-exam-planning-curriculum.js",
  "public/js/imis-exam-curriculum-meta.js"
];

const SERVER_ROUTE_FILES = [
  "routes/exam-workflow-pipeline.js",
  "routes/exam-result-database.js",
  "routes/exam-results-hub.js",
  "routes/exam-results.js",
  "routes/joel-omino-exam.js",
  "routes/exam-planning.js",
  "routes/exam-engine.js"
];

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function collectClientApiCalls(source, file) {
  const calls = new Set();
  const patterns = [
    /["'`](\/api\/exam-engine\/[^"'`?\s]+)/g,
    /["'`](\/api\/exam-engine\/[^"'`]+)\$\{/g
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(source))) {
      let p = m[1].split("${")[0].split("?")[0].replace(/\/+$/, "");
      p = p.replace(/\$\{[^}]+\}/g, ":param");
      if (p.startsWith("/api/")) calls.add(`${file} → ${p}`);
    }
  }
  return calls;
}

function collectServerRoutes(source, file = "") {
  const routes = new Set();
  const constants = {};
  const constRe = /const\s+(\w+)\s*=\s*[`'"]([^`'"]+)[`'"]/g;
  let m;
  while ((m = constRe.exec(source))) {
    if (m[2].startsWith("/api/")) constants[m[1]] = m[2];
  }
  const expand = (raw) => {
    let p = raw;
    for (const [name, val] of Object.entries(constants)) {
      p = p.replace(new RegExp(`\\$\\{${name}\\}`, "g"), val);
    }
    return p.replace(/\/+$/, "");
  };
  const re = /app\.(?:get|post|put|delete|patch)\(\s*[`'"]([^`'"]+)[`'"]/g;
  while ((m = re.exec(source))) {
    let p = expand(m[1]);
    if (p.includes("${")) p = p.replace(/\$\{[^}]+\}/g, ":param");
    if (p.startsWith("/api/")) routes.add(p);
  }
  const templateRe = /app\.(?:get|post|put|delete|patch)\(\s*`([^`]+)`/g;
  while ((m = templateRe.exec(source))) {
    let p = expand(m[1]);
    if (p.includes("${")) p = p.replace(/\$\{[^}]+\}/g, ":param");
    if (p.startsWith("/api/")) routes.add(p);
  }
  const aliasRe = /alias\(\s*[`'"]([^`'"]+)[`'"]\s*,\s*\[([^\]]+)\]/g;
  while ((m = aliasRe.exec(source))) {
    routes.add(m[1].replace(/\/+$/, ""));
    m[2].match(/[`'"]([^`'"]+)[`'"]/g)?.forEach((part) => {
      routes.add(part.replace(/[`'"]/g, "").replace(/\/+$/, ""));
    });
  }
  if (file.includes("exam-workflow-pipeline")) {
    routes.add("/api/exam-engine/workflow");
  }
  if (file.includes("exam-result-database")) {
    routes.add("/api/exam-engine/result-database");
  }
  if (file.includes("exam-results-hub")) {
    routes.add("/api/exam-engine/results-hub");
  }
  if (file.includes("joel-omino-exam")) {
    routes.add("/api/exam-engine/joel-omino");
  }
  return routes;
}

function normalizeForMatch(clientPath) {
  return clientPath
    .replace(/\/:\w+/g, "/:param")
    .replace(/\/\d+/g, "/:param");
}

function routeMatches(clientPath, serverRoutes) {
  const norm = normalizeForMatch(clientPath);
  for (const route of serverRoutes) {
    const rNorm = normalizeForMatch(route);
    if (rNorm === norm) return true;
    if (rNorm.includes(":param") && norm.startsWith(rNorm.split(":param")[0])) return true;
    if (norm.includes(":param") && rNorm.startsWith(norm.split(":param")[0])) return true;
  }
  return false;
}

function main() {
  const clientCalls = new Map();
  for (const rel of CLIENT_GLOBS) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const src = read(rel);
    for (const call of collectClientApiCalls(src, rel)) {
      const apiPath = call.split(" → ")[1];
      if (!clientCalls.has(apiPath)) clientCalls.set(apiPath, []);
      clientCalls.get(apiPath).push(call);
    }
  }

  const serverRoutes = new Set();
  for (const rel of SERVER_ROUTE_FILES) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    collectServerRoutes(read(rel), rel).forEach((r) => serverRoutes.add(r));
  }

  const appSrc = read("src/app.js");
  collectServerRoutes(appSrc).forEach((r) => {
    if (r.includes("/exam-engine/") || r.includes("/exam-engine")) serverRoutes.add(r);
  });

  const rows = [];
  for (const [apiPath, refs] of [...clientCalls.entries()].sort()) {
    const ok = routeMatches(apiPath, serverRoutes);
    rows.push({
      path: apiPath,
      status: ok ? "OK" : "MISSING",
      refs: refs.slice(0, 2).join("; ")
    });
  }

  console.log("\n=== Exam API Route Audit ===\n");
  console.log("Path | Status | Client reference");
  console.log("-".repeat(90));
  for (const row of rows) {
    console.log(`${row.path.padEnd(52)} | ${row.status.padEnd(7)} | ${row.refs}`);
  }
  const missing = rows.filter((r) => r.status === "MISSING");
  console.log(`\nTotal client paths: ${rows.length}`);
  console.log(`OK: ${rows.length - missing.length}`);
  console.log(`MISSING: ${missing.length}`);
  if (missing.length) {
    console.log("\nMissing routes (investigate app.js mount or add alias):");
    missing.forEach((r) => console.log(`  - ${r.path}`));
    process.exitCode = 1;
  }
}

main();
