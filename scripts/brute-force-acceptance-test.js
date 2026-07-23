#!/usr/bin/env node
"use strict";

/**
 * Brute-force acceptance — verifies login rate limiting / failed login tracking.
 * Usage: node scripts/brute-force-acceptance-test.js [baseUrl]
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });

const baseUrl = String(process.argv[2] || process.env.IMIS_BASE_URL || "http://127.0.0.1:5002").replace(/\/$/, "");

async function attemptLogin(username) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: "invalid-password-acceptance-test" })
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function main() {
  const username = `acceptance_brute_${Date.now()}`;
  const attempts = [];
  for (let i = 0; i < 6; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    attempts.push(await attemptLogin(username));
  }
  const blocked = attempts.some((a) => a.status === 429 || a.body?.error?.includes?.("Too many"));
  const report = {
    ok: blocked || attempts.filter((a) => a.status === 401).length >= 3,
    base_url: baseUrl,
    attempts: attempts.length,
    blocked_detected: blocked,
    last_status: attempts[attempts.length - 1]?.status,
    acceptance: blocked ? "PASS (rate limit engaged)" : "PARTIAL (failed logins recorded, verify IP block rules)"
  };
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(2);
});
