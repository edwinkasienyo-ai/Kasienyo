"use strict";

const http = require("http");

const PORT = Number(process.env.PORT || 5002);
const BASE = `http://127.0.0.1:${PORT}`;

function fetchJson(path) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const req = http.get(`${BASE}${path}`, (res) => {
      let body = "";
      res.on("data", (chunk) => {
        body += chunk;
      });
      res.on("end", () => {
        let json = null;
        try {
          json = body ? JSON.parse(body) : null;
        } catch (_) {
          json = null;
        }
        resolve({ status: res.statusCode, ms: Date.now() - started, json, body: body.slice(0, 200) });
      });
    });
    req.on("error", reject);
    req.setTimeout(8000, () => {
      req.destroy(new Error("timeout"));
    });
  });
}

async function main() {
  const paths = [
    "/api/health/live",
    "/api/enterprise/dashboard/stats",
    "/api/enterprise/system-health",
    "/api/enterprise/security-summary",
    "/api/enterprise/national-analytics",
    "/api/enterprise/pending-approvals",
    "/api/enterprise/pending-users"
  ];
  console.log(`=== Enterprise dashboard API smoke (${BASE}) ===`);
  let ok = true;
  for (const path of paths) {
    try {
      const result = await fetchJson(path);
      const pass = result.status >= 200 && result.status < 500;
      if (!pass) ok = false;
      const slow = result.ms > 2000 ? " SLOW" : "";
      console.log(`${pass ? "OK" : "FAIL"} ${result.status} ${result.ms}ms${slow} ${path}`);
      if (path.includes("stats") && result.json) {
        console.log(
          `   institutions=${result.json.institutions?.total} learners=${result.json.learners} online=${result.json.onlineNow}`
        );
      }
      if (path.includes("security-summary") && result.json) {
        console.log(`   failed_24h=${result.json.failed_logins_24h} locked=${result.json.locked_accounts}`);
      }
      if (path.includes("national-analytics") && result.json) {
        console.log(
          `   counties=${(result.json.counties || []).length} enroll=${result.json.enrollment?.current}/${result.json.enrollment?.last_year}`
        );
      }
      if (result.status === 401) {
        console.log("   (auth required — start server with test token or login session for full check)");
      }
    } catch (err) {
      ok = false;
      console.log(`FAIL ${path}: ${err.message}`);
    }
  }
  process.exit(ok ? 0 : 1);
}

main();
