#!/usr/bin/env node
"use strict";

/**
 * Wave 0 static checks — isJoel must be defined in exam performance call chain.
 * Run: node scripts/test-wave0-exam-perf-static.js
 */

const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const dashboardApi = fs.readFileSync(path.join(root, "routes/dashboard-api.js"), "utf8");
const pollingGuard = fs.readFileSync(path.join(root, "public/js/imis-polling-guard.js"), "utf8");
const workflowJs = fs.readFileSync(path.join(root, "public/js/imis-exam-workflow-pipeline.js"), "utf8");
const dashboardData = fs.readFileSync(path.join(root, "public/js/dashboard-data.js"), "utf8");

function extractFunction(source, name) {
  const re = new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\([\\s\\S]*?(?=\\n(?:async\\s+)?function\\s+[A-Za-z]|\\nmodule\\.exports)`);
  const m = source.match(re);
  return m ? m[0] : "";
}

function assertIsJoelDefined(fnSource, fnName) {
  const usesIsJoel = /\bisJoel\b/.test(fnSource.replace(/function\s+\w+\([^)]*isJoel[^)]*\)/, ""));
  const definesIsJoel = /\b(const|let|var)\s+isJoel\s*=/.test(fnSource)
    || /function\s+\w+\([^)]*\bisJoel\b/.test(fnSource);
  if (usesIsJoel && !definesIsJoel) {
    throw new Error(`${fnName} references isJoel without defining it`);
  }
}

const checks = [];

try {
  assertIsJoelDefined(extractFunction(dashboardApi, "buildCurrentExamPerformance"), "buildCurrentExamPerformance");
  assertIsJoelDefined(extractFunction(dashboardApi, "buildLastExamPerformance"), "buildLastExamPerformance");
  assertIsJoelDefined(extractFunction(dashboardApi, "scoreModerationLearner"), "scoreModerationLearner");
  checks.push("isJoel defined in buildCurrentExamPerformance / buildLastExamPerformance");
} catch (e) {
  console.error("FAIL:", e.message);
  process.exit(1);
}

if (!/circuitOpen|recordPollFailure|MAX_FAILURES/.test(pollingGuard)) {
  console.error("FAIL: imis-polling-guard.js missing circuit breaker");
  process.exit(1);
}
checks.push("polling guard has circuit breaker");

if (!/const storageKey = "imis_exam_wf_rev"/.test(workflowJs)) {
  console.error("FAIL: ensureWorkflowAssetRev still ties storage key to ?v= param");
  process.exit(1);
}
checks.push("workflow asset rev uses fixed sessionStorage key");

if (!/isEndpointCircuitOpen|recordEndpointFailure/.test(dashboardData)) {
  console.error("FAIL: dashboard-data.js missing endpoint circuit breaker");
  process.exit(1);
}
checks.push("dashboard-data has endpoint-level circuit breaker");

require(path.join(root, "routes/dashboard-api.js"));
checks.push("dashboard-api.js loads without ReferenceError");

console.log("Wave 0 static checks passed:");
checks.forEach((c) => console.log("  ✓", c));
process.exit(0);
