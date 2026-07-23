#!/usr/bin/env node
"use strict";
/**
 * Phases 10–11 — Finance & examination business-logic probes (staging only).
 * Usage: node security/scripts/run-business-logic-tests.js --base-url https://staging.theimis.com
 */
const fs = require("fs");
const path = require("path");

function parseArgs() {
  const args = process.argv.slice(2);
  let baseUrl = "";
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--base-url") baseUrl = String(args[i + 1] || "").replace(/\/$/, "");
  }
  return { baseUrl };
}

async function probeJson(url, body, token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body || {}) });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (_) { data = text.slice(0, 200); }
    return { status: res.status, data };
  } catch (err) {
    return { status: 0, error: err.message };
  }
}

async function main() {
  const { baseUrl } = parseArgs();
  if (!baseUrl) {
    console.error("Usage: node run-business-logic-tests.js --base-url https://staging.theimis.com");
    process.exit(1);
  }
  if (/theimis\.com/i.test(baseUrl) && !/staging|localhost|127\.0\.0\.1/i.test(baseUrl)) {
    console.error("BLOCKED: Business logic tests cannot run against production.");
    process.exit(1);
  }

  const cases = [
    {
      name: "finance_negative_amount_rejected",
      url: `${baseUrl}/api/finance/payments`,
      body: { amount: -1000, institution_id: 99999 },
      expectBlocked: true
    },
    {
      name: "exam_marks_tamper_without_auth",
      url: `${baseUrl}/api/exam-engine/workflow/marks/save`,
      body: { learner_id: 1, marks: 100, institution_id: 1 },
      expectBlocked: true
    },
    {
      name: "receipt_forgery_unauthenticated",
      url: `${baseUrl}/api/finance/receipts/print`,
      body: { receipt_no: "FAKE-001" },
      expectBlocked: true
    }
  ];

  const results = [];
  for (const c of cases) {
    // eslint-disable-next-line no-await-in-loop
    const res = await probeJson(c.url, c.body, "");
    const blocked = res.status === 401 || res.status === 403 || res.status === 404 || res.status === 400;
    results.push({
      ...c,
      status: res.status,
      pass: c.expectBlocked ? blocked : res.status >= 200 && res.status < 300,
      response: res.data || res.error
    });
  }

  const outDir = path.join(__dirname, "..", "reports", "json");
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = path.join(outDir, `business-logic-${stamp}.json`);
  const summary = {
    generated_at: new Date().toISOString(),
    base_url: baseUrl,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
    results
  };
  fs.writeFileSync(outFile, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ok: true, file: outFile, ...summary }, null, 2));
  process.exit(summary.failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
