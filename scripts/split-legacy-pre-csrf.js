#!/usr/bin/env node
"use strict";
/**
 * Split legacy-routes-pre-csrf.js into domain files under src/bootstrap/legacy/
 * Run: node scripts/split-legacy-pre-csrf.js
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "src/bootstrap/legacy-routes-pre-csrf.js.pre-domain-split");
const OUT_DIR = path.join(ROOT, "src/bootstrap/legacy");
const AGG = path.join(ROOT, "src/bootstrap/legacy-routes-pre-csrf.js");
const SHARED = path.join(ROOT, "src/bootstrap/shared.js");

const DOMAINS = [
  { file: "exam-routes.js", fn: "registerExamLegacyRoutes", key: "exam" },
  { file: "finance-routes.js", fn: "registerFinanceLegacyRoutes", key: "finance" },
  { file: "attendance-routes.js", fn: "registerAttendanceLegacyRoutes", key: "attendance" },
  { file: "staff-routes.js", fn: "registerStaffLegacyRoutes", key: "staff" },
  { file: "learners-routes.js", fn: "registerLearnersLegacyRoutes", key: "learners" },
  { file: "institution-routes.js", fn: "registerInstitutionLegacyRoutes", key: "institution" },
  { file: "misc-routes.js", fn: "registerMiscLegacyRoutes", key: "misc" }
];

function classify(routePath) {
  const p = String(routePath || "").toLowerCase();
  if (
    /^\/api\/exam|^\/api\/cbc|^\/api\/academic|^\/api\/curriculum|^\/api\/marks|^\/api\/merit|^\/api\/question|^\/api\/assessment|^\/api\/ai\//.test(
      p
    )
  )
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

function extractRouteBlocks(bodyLines, lineOffset) {
  const blocks = [];
  let i = 0;
  while (i < bodyLines.length) {
    const line = bodyLines[i];
    if (!/^  app\.(get|post|put|delete|patch)\(/.test(line)) {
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
    for (let j = i; j < bodyLines.length; j++) {
      const l = bodyLines[j];
      for (const ch of l) {
        if (ch === "(") {
          depth++;
          started = true;
        } else if (ch === ")") depth--;
      }
      if (started && depth <= 0) {
        const blockLines = bodyLines.slice(start, j + 1);
        const blockText = blockLines.join("\n");
        const pathMatch = blockText.match(/app\.(?:get|post|put|delete|patch)\([\s\S]*?["'`]([^"'`]+)["'`]/);
        blocks.push({
          start,
          end: j,
          domain: classify(pathMatch?.[1]),
          path: pathMatch?.[1] || "(unknown)",
          startLine: start + lineOffset + 1
        });
        i = j + 1;
        break;
      }
    }
    if (i === start) i++;
  }
  return blocks;
}

function buildDomainBodies(allLines, bodyStart, bodyEnd, blocks) {
  const bodyLines = allLines.slice(bodyStart, bodyEnd + 1);
  const lineDomain = new Array(bodyLines.length).fill(null);

  for (const b of blocks) {
    for (let i = b.start; i <= b.end; i++) lineDomain[i] = b.domain;
  }

  // Assign non-route lines to domain of next route block
  let nextDomain = "misc";
  for (let i = bodyLines.length - 1; i >= 0; i--) {
    if (lineDomain[i]) nextDomain = lineDomain[i];
    else lineDomain[i] = nextDomain;
  }

  const domainLines = {};
  for (const d of DOMAINS) domainLines[d.key] = [];

  for (let i = 0; i < bodyLines.length; i++) {
    const domain = lineDomain[i] || "misc";
    domainLines[domain].push(bodyLines[i]);
  }

  return domainLines;
}

function filterSharedImports(bodyText, sharedKeys) {
  return sharedKeys
    .filter((name) => new RegExp(`\\b${name}\\b`).test(bodyText))
    .sort();
}

function fixLegacyPaths(text) {
  return text
    .replace(/require\((['"])\.\.\/services\//g, "require($1../../services/")
    .replace(/require\((['"])\.\.\/utils\//g, "require($1../../utils/")
    .replace(/require\((['"])\.\.\/routes\//g, "require($1../../routes/")
    .replace(/require\((['"])\.\.\/config\//g, "require($1../../config/");
}

function buildDomainFile(fnName, bodyLines, sharedNames) {
  const body = fixLegacyPaths(bodyLines.join("\n"));
  const destruct = sharedNames.length
    ? `const {\n  ${sharedNames.join(",\n  ")}\n} = require("../shared");\n\n`
    : "";
  return `"use strict";

${destruct}function ${fnName}(app) {
${body}
}

module.exports = { ${fnName} };
`;
}

function buildAggregator() {
  const calls = DOMAINS.map(
    (d) => `  require("./legacy/${d.file.replace(".js", "")}").${d.fn}(app);`
  ).join("\n");
  return `"use strict";

function registerLegacyRoutesPreCsrf(app) {
${calls}
}

module.exports = { registerLegacyRoutesPreCsrf };
`;
}

function main() {
  const source = fs.readFileSync(SRC, "utf8");
  const allLines = source.split(/\r?\n/);

  const fnStart = allLines.findIndex((l) => l.startsWith("function registerLegacyRoutesPreCsrf"));
  if (fnStart < 0) throw new Error("Could not locate registerLegacyRoutesPreCsrf");

  let depth = 0;
  let fnEnd = -1;
  for (let i = fnStart; i < allLines.length; i++) {
    const line = allLines[i];
    for (const ch of line) {
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
    }
    if (i > fnStart && depth === 0) {
      fnEnd = i;
      break;
    }
  }
  if (fnEnd < 0) throw new Error("Could not locate registerLegacyRoutesPreCsrf body end");

  const bodyStart = fnStart + 1;
  const bodyEnd = fnEnd - 1;
  const bodyLines = allLines.slice(bodyStart, bodyEnd + 1);

  const blocks = extractRouteBlocks(bodyLines, bodyStart);
  const domainLines = buildDomainBodies(allLines, bodyStart, bodyEnd, blocks);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const sharedKeys = Object.keys(require(SHARED));

  for (const d of DOMAINS) {
    const lines = domainLines[d.key];
    const bodyText = lines.join("\n");
    const used = filterSharedImports(bodyText, sharedKeys);
    fs.writeFileSync(path.join(OUT_DIR, d.file), buildDomainFile(d.fn, lines, used));
    console.log(`${d.file}: ${lines.length} lines, ${blocks.filter((b) => b.domain === d.key).length} routes, ${used.length} shared imports`);
  }

  fs.writeFileSync(AGG, buildAggregator());
  console.log("\nWrote thin aggregator legacy-routes-pre-csrf.js");
  console.log("Total routes parsed:", blocks.length);
}

main();
