#!/usr/bin/env node
"use strict";
/**
 * Print per-learner composite corrections from latest audit report or live scan.
 * Usage: node scripts/joel-composite-per-learner-report.js [--active-batch]
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ACTIVE = process.argv.includes("--active-batch");
const reportsDir = path.join(__dirname, "../reports");

function latestFile(prefix) {
  if (!fs.existsSync(reportsDir)) return null;
  return fs.readdirSync(reportsDir)
    .filter((f) => f.startsWith(prefix))
    .map((f) => ({ f, t: fs.statSync(path.join(reportsDir, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t)[0]?.f || null;
}

const perLearner = latestFile("joel-composite-per-learner-");
if (!perLearner) {
  const args = ACTIVE ? "--dry-run --active-batch" : "--dry-run";
  execSync(`node scripts/audit-joel-composite-full.js ${args}`, { stdio: "inherit", cwd: path.join(__dirname, "..") });
}

const file = latestFile("joel-composite-per-learner-");
if (!file) {
  console.error("No per-learner report found.");
  process.exit(1);
}
const full = path.join(reportsDir, file);
console.log(`\n=== Per-learner corrections: ${file} ===\n`);
const text = fs.readFileSync(full, "utf8");
console.log(text.slice(0, 120000));
if (text.length > 120000) console.log(`\n... truncated (${text.length} chars total). Full file: ${full}`);
