"use strict";
/** Fail CI/pre-commit when module files exceed line-count caps. */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

const LIMITS = {
  "public/js/modules/**/*.js": 800,
  "public/js/exam-v2/**/*.js": 800,
  "routes/**/*.js": 1500,
  "src/services/**/*.js": 1500
};

/** Known legacy monoliths — must shrink via Phase 2/4; cannot grow on commit. */
const LEGACY_OVERSIZED = {
  "routes/dashboard-api.js": 4322,
  "routes/exam-engine.js": 1625,
  "routes/exam-workflow-pipeline.js": 2263,
  "routes/professional-documents-engine.js": 1532,
  "src/services/examWorkflowPipelineService.js": 9729,
  "src/services/institutionMeritReportService.js": 2198,
  "src/services/joelOminoLearningAreaGroups.js": 1801,
  "src/services/leaveRecoveryService.js": 1599,
  "src/services/presentationDemoSeedService.js": 1630
};

function walkDir(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkDir(p, ext));
    else if (ent.isFile() && p.endsWith(ext)) out.push(p);
  }
  return out;
}

function listFiles(relPattern) {
  const normalized = relPattern.replace(/\\/g, "/");
  if (normalized === "public/js/modules/**/*.js") {
    return walkDir(path.join(ROOT, "public/js/modules"), ".js");
  }
  if (normalized === "public/js/exam-v2/**/*.js") {
    return walkDir(path.join(ROOT, "public/js/exam-v2"), ".js");
  }
  if (normalized === "routes/**/*.js") {
    return walkDir(path.join(ROOT, "routes"), ".js");
  }
  if (normalized === "src/services/**/*.js") {
    return walkDir(path.join(ROOT, "src/services"), ".js");
  }
  return [];
}

let failed = false;
for (const [pattern, maxLines] of Object.entries(LIMITS)) {
  const files = listFiles(pattern);
  for (const file of files) {
    const rel = path.relative(ROOT, file).replace(/\\/g, "/");
    const lines = fs.readFileSync(file, "utf8").split("\n").length;
    const legacyCap = LEGACY_OVERSIZED[rel];
    if (legacyCap != null) {
      if (lines > legacyCap) {
        console.error(`FAIL: ${rel} grew to ${lines} lines (legacy ceiling ${legacyCap})`);
        failed = true;
      }
      continue;
    }
    if (lines > maxLines) {
      console.error(`FAIL: ${rel} has ${lines} lines (max ${maxLines})`);
      failed = true;
    }
  }
}
if (failed) process.exit(1);
console.log("OK: all capped module files within limits.");
