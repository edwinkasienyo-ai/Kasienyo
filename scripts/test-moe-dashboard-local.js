"use strict";

const http = require("http");

const PORT = Number(process.env.PORT || 5081);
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
        resolve({ status: res.statusCode, ms: Date.now() - started, json, body: body.slice(0, 300) });
      });
    });
    req.on("error", reject);
    req.setTimeout(8000, () => {
      req.destroy(new Error("timeout"));
    });
  });
}

async function main() {
  const year = encodeURIComponent(process.env.MOE_TEST_YEAR || "2026/2027");
  const term = encodeURIComponent(process.env.MOE_TEST_TERM || "Term 3");
  const inst = process.env.MOE_TEST_INST || "";
  const q = `academic_year=${year}&term=${term}${inst ? `&institution_id=${inst}` : ""}`;

  const paths = [
    `/api/health/live`,
    `/api/moe/dashboard/stats?${q}`,
    `/api/moe/dashboard/enrollment?${q}`,
    `/api/moe/dashboard/attendance-grid?${inst ? `institution_id=${inst}` : ""}`,
    `/api/moe/dashboard/discipline?${inst ? `institution_id=${inst}` : ""}`,
    `/api/moe/dashboard/assets?${inst ? `institution_id=${inst}` : ""}`,
    `/api/moe/dashboard/performance-county?${q}`,
    `/api/moe/dashboard/bom-compliance?${inst ? `institution_id=${inst}` : ""}`
  ];

  console.log(`=== MoE dashboard API smoke (${BASE}) ===`);
  let ok = true;
  for (const path of paths) {
    try {
      const result = await fetchJson(path);
      const pass = result.status >= 200 && result.status < 500;
      if (!pass) ok = false;
      const slow = result.ms > 2000 ? " SLOW" : "";
      console.log(`${pass ? "OK" : "FAIL"} ${result.status} ${result.ms}ms${slow} ${path.split("?")[0]}`);
      if (path.includes("stats") && result.json) {
        console.log(
          `   learners=${result.json.totalLearners} enrollTerm=${result.json.enrollmentThisTerm} yoy=${result.json.enrollmentYoY} trend=${result.json.enrollmentTrendLabel}`
        );
      }
      if (path.includes("enrollment") && result.json) {
        console.log(`   gradeStreamGrid=${(result.json.gradeStreamGrid || []).length} grades=${(result.json.grades || []).length}`);
      }
      if (path.includes("attendance-grid") && result.json) {
        console.log(`   registerUpdated=${result.json.registerUpdated} rows=${(result.json.rows || []).length}`);
      }
      if (result.status === 401) {
        console.log("   (auth required — endpoints may need session cookie for full check)");
      }
    } catch (err) {
      ok = false;
      console.log(`FAIL ${path}: ${err.message}`);
    }
  }
  process.exit(ok ? 0 : 1);
}

main();
