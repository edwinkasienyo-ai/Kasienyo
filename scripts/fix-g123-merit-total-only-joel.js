#!/usr/bin/env node
"use strict";
/**
 * Joel Omino — fix Grade 1–3 total-only marks (Orange/Violet) and phantom 100 on G2/G3.
 * - Total-only CSV rows: store TOT/Jumla only; delete fabricated GRM/READ/LUG/KUS.
 * - Phantom 100 parent rows removed when component sums differ.
 *
 * Usage:
 *   node scripts/fix-g123-merit-total-only-joel.js --batch 26-27-02-MT-ALL-001
 *   node scripts/fix-g123-merit-total-only-joel.js --batch 26-27-02-MT-ALL-001 --dry-run
 */

require("dotenv").config();
const { spawnSync } = require("child_process");
const path = require("path");

const batch = (() => {
  const i = process.argv.indexOf("--batch");
  return i >= 0 ? process.argv[i + 1] : "26-27-02-MT-ALL-001";
})();
const dryRun = process.argv.includes("--dry-run");
const root = path.join(__dirname, "..");
const node = process.execPath;

function run(label, script, mode = null, extraArgs = []) {
  console.log(`\n[IMIS] === ${label} ===`);
  const args = mode
    ? [path.join(__dirname, script), mode, "--batch", batch, ...extraArgs]
    : [path.join(__dirname, script), "--batch", batch, ...extraArgs];
  if (dryRun) args.push("--dry-run");
  const r = spawnSync(node, args, { cwd: root, stdio: "inherit", env: { ...process.env, NODE_NO_WARNINGS: "1" } });
  if (r.status !== 0 && r.status !== 1) {
    console.error(`[IMIS] ${label} exited ${r.status}`);
  }
  return r.status || 0;
}

console.log("[IMIS] G1–3 total-only + phantom-100 fix");
console.log("[IMIS] Batch:", batch, dryRun ? "(DRY RUN)" : "");

run("Step 1 — CSV reconcile (total-only: TOT/Jumla only, no split)", "reconcile-csv-marks-joel.js");
run("Step 2 — G1–3 composite audit/fix", "audit-g123-composite-marks-joel.js", "fix");
run("Step 3 — Post-audit verify", "audit-g123-composite-marks-joel.js", "audit");

console.log("\n[IMIS] Done. Hard refresh dashboard (Ctrl+Shift+R) and reload provisional merit list.");
