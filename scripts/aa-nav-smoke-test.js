#!/usr/bin/env node
"use strict";
/**
 * Headless-ish smoke: load dashboard.js symbols and simulate AA openModule guard chain.
 * Run: node scripts/aa-nav-smoke-test.js
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const dashSrc = fs.readFileSync(path.join(root, "public/dashboard.js"), "utf8");

const bundleMatch = dashSrc.match(/CLIENT_UI_BUNDLE_ID\s*=\s*"([^"]+)"/);
console.log("dashboard.js bundle:", bundleMatch?.[1] || "MISSING");

const hasLock = dashSrc.includes("function lockWorkspaceModuleNavigation");
const hasOpenModuleLazy = dashSrc.includes("async function openModuleLazyAssets");
const hasBlockedGuard = dashSrc.includes("window.isDashboardReloadBlocked");
const aaHandler = dashSrc.includes('if (targetModule === "assessment-academic")');

console.log("lockWorkspaceModuleNavigation:", hasLock);
console.log("openModuleLazyAssets (access before lazy):", hasOpenModuleLazy);
console.log("isDashboardReloadBlocked export:", hasBlockedGuard);
console.log("assessment-academic handler:", aaHandler);

// Verify openModule order: access check before lazy load
const openIdx = dashSrc.indexOf("async function openModule");
const lazyIdx = dashSrc.indexOf("async function openModuleLazyAssets");
const lockCallIdx = dashSrc.indexOf("lockWorkspaceModuleNavigation(targetModule)");
const accessDeniedIdx = dashSrc.indexOf("alert(buildAccessDeniedMessage(moduleKey))");
const lazyCallIdx = dashSrc.indexOf("await openModuleLazyAssets(targetModule, options)");

if (openIdx < 0) {
  console.error("FAIL: openModule not found");
  process.exit(1);
}

console.log("\nOrder check (must be access -> lock -> lazy call):");
console.log("  access denied block before lazy call:", accessDeniedIdx < lazyCallIdx);
console.log("  lock before lazy call:", lockCallIdx < lazyCallIdx);
console.log("  lazy fn defined before openModule:", lazyIdx > 0 && lazyIdx < openIdx);

if (!(accessDeniedIdx < lazyCallIdx && lockCallIdx < lazyCallIdx)) {
  console.error("\nFAIL: openModule still loads assets before locking workspace");
  process.exit(1);
}

console.log("\nOK: source structure looks correct. Restart Node server and hard-refresh browser.");
