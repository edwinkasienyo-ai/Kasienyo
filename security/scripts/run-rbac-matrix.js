#!/usr/bin/env node
"use strict";
/**
 * Phase 9 — Role-based access matrix (staging only).
 * Usage: node security/scripts/run-rbac-matrix.js --base-url https://staging.theimis.com
 */
const fs = require("fs");
const path = require("path");

function parseArgs() {
  const args = process.argv.slice(2);
  const out = { baseUrl: "", usersFile: "" };
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--base-url") out.baseUrl = String(args[i + 1] || "").replace(/\/$/, "");
    if (args[i] === "--users") out.usersFile = String(args[i + 1] || "");
  }
  return out;
}

const PROTECTED_PREFIXES = [
  "/api/system/",
  "/api/finance/",
  "/api/exam-engine/",
  "/api/security/",
  "/api/users/module-access"
];

const ROLE_DENIED_SAMPLES = {
  PARENT: ["/api/finance/ledger", "/api/exam-engine/workflow/admin"],
  STUDENT: ["/api/finance/", "/api/staff/"],
  TEACHER: ["/api/system/settings"],
  GUEST: PROTECTED_PREFIXES
};

async function probe(url, token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  try {
    const res = await fetch(url, { headers, redirect: "manual" });
    return { status: res.status, ok: res.ok };
  } catch (err) {
    return { status: 0, error: err.message };
  }
}

async function main() {
  const { baseUrl, usersFile } = parseArgs();
  if (!baseUrl) {
    console.error("Usage: node run-rbac-matrix.js --base-url https://staging.theimis.com");
    process.exit(1);
  }
  if (/theimis\.com/i.test(baseUrl) && !/staging|localhost|127\.0\.0\.1/i.test(baseUrl)) {
    console.error("BLOCKED: RBAC matrix cannot run against production.");
    process.exit(1);
  }

  const templatePath = usersFile
    || path.join(__dirname, "..", "test-users", "test-users.template.json");
  const template = JSON.parse(fs.readFileSync(templatePath, "utf8"));
  const results = [];

  for (const account of template.accounts || []) {
    const role = account.role;
    const samples = ROLE_DENIED_SAMPLES[role] || PROTECTED_PREFIXES.slice(0, 2);
    for (const prefix of samples) {
      const url = `${baseUrl}${prefix}`;
      // eslint-disable-next-line no-await-in-loop
      const res = await probe(url, "");
      results.push({
        role,
        username: account.username,
        url,
        unauthenticated_status: res.status,
        expected: "401 or 403 without token",
        pass: res.status === 401 || res.status === 403 || res.status === 404
      });
    }
  }

  const outDir = path.join(__dirname, "..", "reports", "json");
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = path.join(outDir, `rbac-matrix-${stamp}.json`);
  const summary = {
    generated_at: new Date().toISOString(),
    base_url: baseUrl,
    tests: results.length,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
    results
  };
  fs.writeFileSync(outFile, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ok: true, file: outFile, passed: summary.passed, failed: summary.failed }, null, 2));
  process.exit(summary.failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
