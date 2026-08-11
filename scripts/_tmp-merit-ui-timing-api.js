#!/usr/bin/env node
"use strict";
/**
 * Simulates merit-list UI hydration API chain (no browser) for batch timing.
 * Usage: node scripts/_tmp-merit-ui-timing-api.js [batchId] [baseUrl]
 */
require("dotenv").config();
const http = require("http");

const batchId = process.argv[2] || "56";
const base = (process.argv[3] || "http://127.0.0.1:5080").replace(/\/$/, "");

function timed(label, fn) {
  const t0 = Date.now();
  return fn().finally(() => {
    const ms = Date.now() - t0;
    console.log(`[merit-ui-timing] ${label}: ${ms}ms`);
    return ms;
  });
}

function fetchJson(path, opts = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, base);
    const reqOpts = {
      method: opts.method || "GET",
      headers: { Accept: "application/json", ...(opts.headers || {}) },
      timeout: opts.timeoutMs || 15000
    };
    const req = http.request(url, reqOpts, (res) => {
      let body = "";
      res.on("data", (c) => { body += c; });
      res.on("end", () => {
        let data = {};
        try { data = JSON.parse(body); } catch (_) { data = { raw: body.slice(0, 200) }; }
        resolve({ status: res.statusCode, data });
      });
    });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error(`timeout: ${path}`)); });
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

(async () => {
  const steps = {};
  const instQ = "institution_id=3";
  steps.getMeritList = await timed("getMeritList", () =>
    fetchJson(`/api/exam-engine/workflow/merit-list/${batchId}?${instQ}`)
  );
  if (steps.getMeritList?.data?.list_json?.entries?.length) {
    console.log("[merit-ui-timing] fast path: existing merit list — skip generate");
    process.exit(0);
  }
  steps.getModeration = await timed("getModeration", () =>
    fetchJson(`/api/exam-engine/workflow/moderation?batch_id=${batchId}&skip_auto_process=1&${instQ}`)
  );
  steps.generate = await timed("generateMeritList", () =>
    fetchJson(`/api/exam-engine/workflow/merit-list/${batchId}/generate?${instQ}`, {
      method: "POST",
      body: "{}",
      headers: { "Content-Type": "application/json" }
    })
  );
  console.log("[merit-ui-timing] done", {
    meritEntries: steps.generate?.data?.list_json?.entries?.length || 0
  });
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
