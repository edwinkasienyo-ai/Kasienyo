#!/usr/bin/env node
"use strict";

/**
 * Phase 12 — Deployment impact report (run before every production deploy)
 * Usage: node scripts/deployment-impact-report.js [base_ref]
 */

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const baseRef = process.argv[2] || process.env.LAST_DEPLOYED_TAG || "HEAD~20";
const root = path.resolve(__dirname, "..");

function run(cmd) {
  try {
    return execSync(cmd, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch (err) {
    return err.stdout?.trim() || err.stderr?.trim() || "";
  }
}

const stat = run(`git diff --stat ${baseRef} HEAD`);
const log = run(`git log ${baseRef}..HEAD --oneline`);
const migrations = fs.readdirSync(path.join(root, "sql/migrations")).filter((f) => f.endsWith(".sql"));

console.log("=== IMIS Deployment Impact Report ===");
console.log(`Base ref: ${baseRef}`);
console.log(`Generated: ${new Date().toISOString()}`);
console.log("\n--- Files changed ---");
console.log(stat || "(no git diff — not a git repo or same ref)");
console.log("\n--- Commits ---");
console.log(log || "(none)");
console.log("\n--- Migrations present in repo ---");
migrations.slice(-10).forEach((m) => console.log(`  sql/migrations/${m}`));
console.log("\n--- Rollback plan ---");
console.log(`  1. git revert / checkout ${baseRef} on deploy branch`);
console.log("  2. Restore DB from backups/ if migration was applied");
console.log("  3. docker compose -f docker-compose.prod.yml up -d --build app nginx");
console.log("\n--- Approval gate ---");
console.log("  Require explicit administrator approval before proceeding.");
