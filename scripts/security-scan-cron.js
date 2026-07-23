#!/usr/bin/env node
"use strict";

/**
 * Security scan cron — run on VPS via crontab or deploy acceptance.
 * Usage: node scripts/security-scan-cron.js
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });

async function main() {
  const app = require("../src/app");
  const { runSecurityScan } = require("../src/services/securityScanService");
  const scan = await runSecurityScan(app);
  const open = (scan.findings || []).filter((f) => f.status === "OPEN");
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ ok: true, summary: scan.summary, open_count: open.length }, null, 2));
  open.forEach((f) => {
    // eslint-disable-next-line no-console
    console.log(`[OPEN] ${f.severity} ${f.id}: ${f.title}`);
  });
  process.exit(open.some((f) => f.severity === "CRITICAL") ? 2 : open.length ? 1 : 0);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(3);
});
