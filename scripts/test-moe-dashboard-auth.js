"use strict";

require("dotenv").config();
const jwt = require("jsonwebtoken");
const http = require("http");
const { query } = require("../src/config/db");

const PORT = Number(process.env.PORT || 5081);
const BASE = `http://127.0.0.1:${PORT}`;

function fetchJson(path, token) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const req = http.get(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token}` } }, (res) => {
      let body = "";
      res.on("data", (c) => {
        body += c;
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
    req.setTimeout(8000, () => req.destroy(new Error("timeout")));
  });
}

async function main() {
  const rows = await query(
    `SELECT id, username, role, institution_id FROM users
     WHERE role IN ('SUPER_SYSTEM_DEVELOPER', 'MINISTRY_OF_EDUCATION', 'MOD')
       AND is_active = 1 LIMIT 1`
  );
  if (!rows.length) throw new Error("No MoE/SSD user found");
  const u = rows[0];
  const secret = String(process.env.JWT_SECRET || "iims-dev-insecure-secret-change-in-production").trim();
  const token = jwt.sign(
    { id: u.id, username: u.username, role: u.role, institution_id: u.institution_id },
    secret,
    { expiresIn: "1h" }
  );

  const year = encodeURIComponent(process.env.MOE_TEST_YEAR || "2026/2027");
  const term = encodeURIComponent(process.env.MOE_TEST_TERM || "Term 3");
  const inst = process.env.MOE_TEST_INST || "3";
  const q = `academic_year=${year}&term=${term}`;
  const qInst = `${q}&institution_id=${inst}`;

  const paths = [
    `/api/moe/dashboard/stats?${q}`,
    `/api/moe/dashboard/stats?${qInst}`,
    `/api/moe/dashboard/enrollment?${qInst}`,
    `/api/moe/dashboard/attendance-grid?institution_id=${inst}`,
    `/api/moe/dashboard/discipline?institution_id=${inst}`,
    `/api/moe/dashboard/assets?institution_id=${inst}`,
    `/api/moe/dashboard/performance-county?${qInst}`,
    `/api/moe/dashboard/bom-compliance?institution_id=${inst}`,
    `/api/moe/dashboard/exam-performance?${qInst}`
  ];

  console.log(`=== MoE dashboard auth test (${BASE}) user=${u.username} role=${u.role} ===`);
  let ok = true;
  for (const path of paths) {
    const r = await fetchJson(path, token);
    const pass = r.status === 200 && r.ms < 2000;
    if (!pass) ok = false;
    console.log(`${pass ? "OK" : "FAIL"} ${r.status} ${r.ms}ms ${path.split("?")[0]}`);
    if (r.status === 404) console.log(`   body: ${r.body}`);
    if (path.includes("stats") && r.json) {
      console.log(
        `   learners=${r.json.totalLearners} male=${r.json.male} female=${r.json.female} national=${r.json.isNationalView} yoy=${r.json.enrollmentYoY} trend=${r.json.enrollmentTrendLabel}`
      );
    }
    if (path.includes("enrollment") && r.json) {
      console.log(`   gradeStreamGrid=${(r.json.gradeStreamGrid || []).length}`);
    }
    if (path.includes("attendance-grid") && r.json) {
      console.log(`   registerUpdated=${r.json.registerUpdated} rows=${(r.json.rows || []).length}`);
    }
  }
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
