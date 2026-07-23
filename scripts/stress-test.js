#!/usr/bin/env node
"use strict";

/**
 * IMIS stress test — concurrent login, dashboard, OTP probe, templates list.
 * Usage: node scripts/stress-test.js [--base http://localhost:5002] [--users 20]
 * Reports written to PERFORMANCE-BOTTLENECK-REPORT.md, API-LATENCY-REPORT.md, MEMORY-CPU-REPORT.md
 */

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { performance } = require("perf_hooks");

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const BASE = getArg("--base", process.env.STRESS_BASE_URL || "http://localhost:5002");
const CONCURRENCY = Number(getArg("--users", process.env.STRESS_USERS || 30));
const USERNAME = getArg("--user", process.env.STRESS_USERNAME || "superdev");
const PASSWORD = getArg("--pass", process.env.STRESS_PASSWORD || "");

const url = new URL(BASE);
const client = url.protocol === "https:" ? https : http;

function request(method, pathname, { headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const req = client.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        path: pathname,
        method,
        headers: { "Content-Type": "application/json", ...headers },
        timeout: 30000
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const ms = performance.now() - started;
          const text = Buffer.concat(chunks).toString("utf8");
          let json = null;
          try {
            json = JSON.parse(text);
          } catch (_) {
            /* ignore */
          }
          resolve({ status: res.statusCode, ms, json, text: text.slice(0, 200) });
        });
      }
    );
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    if (body) req.write(typeof body === "string" ? body : JSON.stringify(body));
    req.end();
  });
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

async function loginOnce() {
  if (!PASSWORD) {
    return { token: null, skipped: true, reason: "Set STRESS_PASSWORD or --pass" };
  }
  const res = await request("POST", "/api/auth/login", {
    body: { username: USERNAME, password: PASSWORD }
  });
  const token = res.json?.token || res.json?.access_token || null;
  return { token, status: res.status, ms: res.ms };
}

async function runScenario(name, fn, times) {
  const latencies = [];
  const errors = [];
  const started = performance.now();
  await Promise.all(
    Array.from({ length: times }, async () => {
      try {
        const r = await fn();
        latencies.push(r.ms ?? 0);
        if (r.status && r.status >= 400) errors.push(`${r.status}`);
      } catch (err) {
        errors.push(err.message);
        latencies.push(30000);
      }
    })
  );
  latencies.sort((a, b) => a - b);
  return {
    name,
    count: times,
    total_ms: performance.now() - started,
    p50: percentile(latencies, 50),
    p95: percentile(latencies, 95),
    p99: percentile(latencies, 99),
    max: latencies[latencies.length - 1] || 0,
    errors: errors.length
  };
}

async function main() {
  const memBefore = process.memoryUsage();
  const cpuBefore = process.cpuUsage();

  const health = await runScenario("GET /api/health", () => request("GET", "/api/health"), CONCURRENCY);
  const buildInfo = await runScenario("GET /api/build-info", () => request("GET", "/api/build-info"), CONCURRENCY);

  const loginSample = await loginOnce();
  let templates = { name: "GET /api/templates", count: 0, skipped: true };
  let dashboard = { name: "GET /dashboard.html", count: 0 };

  if (loginSample.token) {
    const authHeader = { Authorization: `Bearer ${loginSample.token}` };
    templates = await runScenario("GET /api/templates", () =>
      request("GET", "/api/templates", { headers: authHeader }).then((r) => ({ ...r, ms: r.ms }))
    , Math.min(CONCURRENCY, 15));
    dashboard = await runScenario("GET /dashboard.html", () =>
      request("GET", "/dashboard.html?v=121").then((r) => ({ ...r, ms: r.ms }))
    , CONCURRENCY);
  } else {
    dashboard = await runScenario("GET /dashboard.html", () =>
      request("GET", "/dashboard.html?v=121").then((r) => ({ ...r, ms: r.ms }))
    , CONCURRENCY);
  }

  const otpProbe = await runScenario("POST /api/auth/otp/request (expect 4xx without phone)", () =>
    request("POST", "/api/auth/otp/request", { body: {} }).then((r) => ({ ...r, ms: r.ms }))
  , Math.min(10, CONCURRENCY));

  const memAfter = process.memoryUsage();
  const cpuAfter = process.cpuUsage(cpuBefore);
  const scenarios = [health, buildInfo, dashboard, templates, otpProbe].filter(Boolean);

  const root = process.cwd();
  const ts = new Date().toISOString();

  const latencyMd = `# API Latency Report — ${ts}

**Base URL:** ${BASE}  
**Concurrency:** ${CONCURRENCY}  
**Login:** ${loginSample.token ? "OK" : loginSample.reason || "failed"}

| Scenario | Count | p50 ms | p95 ms | p99 ms | max ms | errors |
|----------|-------|--------|--------|--------|--------|--------|
${scenarios.map((s) => `| ${s.name} | ${s.count} | ${Math.round(s.p50)} | ${Math.round(s.p95)} | ${Math.round(s.p99)} | ${Math.round(s.max)} | ${s.errors || 0} |`).join("\n")}
`;

  const perfMd = `# Performance Bottleneck Report — ${ts}

## Summary
- Health p95: **${Math.round(health.p95)} ms**
- Dashboard p95: **${Math.round(dashboard.p95)} ms**
- Templates p95: **${templates.p95 ? Math.round(templates.p95) : "skipped"} ms**

## Observations
${health.p95 > 500 ? "- `/api/health` slow — check DB pool and PM2 cluster load.\n" : "- Health endpoints within target (<500ms p95).\n"}
${dashboard.p95 > 800 ? "- Static dashboard delivery slow — enable Nginx gzip and CDN cache for assets.\n" : "- Dashboard static delivery acceptable.\n"}
${templates.skipped ? "- Templates API skipped (no auth token).\n" : templates.p95 > 1000 ? "- Template list slow — verify `document_templates` indexes (rev121).\n" : "- Template list latency acceptable.\n"}

## Recommendations
1. Run PM2 cluster (2 instances) on 8GB VPS with \`max_memory_restart: 1500M\`.
2. Set \`REDIS_URL\` for rate-limit + template preview cache.
3. Enable Nginx \`gzip\` and \`limit_req\` (see deploy/nginx-themis-production.conf).
`;

  const memMd = `# Memory / CPU Report — ${ts}

| Metric | Before | After |
|--------|--------|-------|
| RSS MB | ${Math.round(memBefore.rss / 1024 / 1024)} | ${Math.round(memAfter.rss / 1024 / 1024)} |
| Heap used MB | ${Math.round(memBefore.heapUsed / 1024 / 1024)} | ${Math.round(memAfter.heapUsed / 1024 / 1024)} |
| CPU user µs | — | ${cpuAfter.user} |
| CPU system µs | — | ${cpuAfter.system} |

Stress client process only — for server metrics use \`pm2 monit\` during load.
`;

  fs.writeFileSync(path.join(root, "API-LATENCY-REPORT.md"), latencyMd);
  fs.writeFileSync(path.join(root, "PERFORMANCE-BOTTLENECK-REPORT.md"), perfMd);
  fs.writeFileSync(path.join(root, "MEMORY-CPU-REPORT.md"), memMd);

  console.log(JSON.stringify({ base: BASE, concurrency: CONCURRENCY, scenarios }, null, 2));
  console.log("Reports: API-LATENCY-REPORT.md, PERFORMANCE-BOTTLENECK-REPORT.md, MEMORY-CPU-REPORT.md");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
