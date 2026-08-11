#!/usr/bin/env node
"use strict";
/** Lightweight concurrent health load test — 2, 10, 50 parallel GETs to /api/health/live */
const http = require("http");
const https = require("https");

const BASE = process.argv[2] || "http://127.0.0.1:5002";
const STAGES = [2, 10, 50];

function fetch(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https") ? https : http;
    const t0 = Date.now();
    const req = lib.get(url, { timeout: 15000 }, (res) => {
      res.resume();
      res.on("end", () => resolve({ ms: Date.now() - t0, status: res.statusCode }));
    });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("timeout")); });
  });
}

async function stage(n) {
  const url = `${BASE.replace(/\/$/, "")}/api/health/live`;
  const t0 = Date.now();
  const results = await Promise.allSettled(Array.from({ length: n }, () => fetch(url)));
  const elapsed = Date.now() - t0;
  const ok = results.filter((r) => r.status === "fulfilled" && r.value.status === 200).length;
  const fail = n - ok;
  const times = results.filter((r) => r.status === "fulfilled").map((r) => r.value.ms);
  const p95 = times.length ? times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)] : 0;
  console.log(`  concurrent=${n} ok=${ok} fail=${fail} wall=${elapsed}ms p95=${p95}ms`);
  return fail === 0;
}

(async () => {
  console.log(`Load test target: ${BASE}`);
  let allOk = true;
  for (const n of STAGES) {
    const ok = await stage(n);
    if (!ok) allOk = false;
  }
  console.log(allOk ? "PASS" : "FAIL");
  process.exit(allOk ? 0 : 1);
})();
