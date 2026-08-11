#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "../src/bootstrap/legacy-routes-pre-csrf.js.pre-domain-split");
const lines = fs.readFileSync(FILE, "utf8").split(/\r?\n/);

function extractRouteBlocks(bodyLines) {
  const blocks = [];
  let i = 0;
  while (i < bodyLines.length) {
    const line = bodyLines[i];
    const startMatch = line.match(/^  app\.(get|post|put|delete|patch)\(/);
    if (!startMatch) {
      i++;
      continue;
    }
    if (/app\.get\s*\(\s*["']securityStateGateActive/.test(line)) {
      i++;
      continue;
    }
    const start = i;
    let depth = 0;
    let started = false;
    let blockLines = [];
    for (let j = i; j < bodyLines.length; j++) {
      const l = bodyLines[j];
      blockLines.push(l);
      for (const ch of l) {
        if (ch === "(") {
          depth++;
          started = true;
        } else if (ch === ")") depth--;
      }
      if (started && depth <= 0) {
        i = j + 1;
        break;
      }
    }
    const blockText = blockLines.join("\n");
    const pathMatch = blockText.match(/app\.(?:get|post|put|delete|patch)\([\s\S]*?["'`]([^"'`]+)["'`]/);
    const methodMatch = blockText.match(/app\.(get|post|put|delete|patch)\(/);
    blocks.push({
      startLine: start + 1,
      endLine: i,
      method: (methodMatch?.[1] || "?").toUpperCase(),
      path: pathMatch?.[1] || "(unknown)"
    });
  }
  return blocks;
}

function classify(routePath) {
  const p = routePath.toLowerCase();
  if (p === "(unknown)") return "misc";
  if (/^\/api\/exam|^\/api\/cbc|^\/api\/academic|^\/api\/curriculum|^\/api\/marks|^\/api\/merit|^\/api\/question|^\/api\/assessment|^\/api\/ai\//.test(p))
    return "exam";
  if (/^\/api\/finance|^\/api\/fees|^\/api\/payment|^\/api\/billing|^\/api\/fee/.test(p)) return "finance";
  if (/^\/api\/attendance|^\/api\/lesson-attendance|^\/api\/lesson-clock/.test(p)) return "attendance";
  if (/^\/api\/staff|^\/api\/teachers|^\/api\/hr|^\/api\/appraisal|^\/api\/vacancies/.test(p)) return "staff";
  if (/^\/api\/learners|^\/api\/admission|^\/api\/learner/.test(p)) return "learners";
  if (
    /^\/api\/institution|^\/api\/institutions|^\/api\/portal|^\/api\/public\/institution|^\/api\/public\/register|^\/api\/public\/users|^\/api\/public\/hoi/.test(
      p
    )
  )
    return "institution";
  return "misc";
}

// Body is inside registerLegacyRoutesPreCsrf — lines 242-18204 (1-indexed)
const bodyLines = lines.slice(241, 18204);
const routes = extractRouteBlocks(bodyLines);

const grouped = {};
for (const r of routes) {
  const domain = classify(r.path);
  if (!grouped[domain]) grouped[domain] = [];
  grouped[domain].push(r);
}

const out = [];
out.push(`Total route registrations: ${routes.length}`);
out.push("");

for (const domain of ["exam", "finance", "attendance", "staff", "learners", "institution", "misc"]) {
  const list = grouped[domain] || [];
  out.push(`=== ${domain.toUpperCase()} (${list.length}) ===`);
  for (const r of list) {
    out.push(`${String(r.startLine).padStart(5)}  ${r.method.padEnd(6)}  ${r.path}`);
  }
  out.push("");
}

const report = out.join("\n");
const reportPath = path.join(__dirname, "../reports/legacy-pre-csrf-route-inventory.txt");
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, report);
console.log(report);
