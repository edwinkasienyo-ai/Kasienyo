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
        resolve({ status: res.statusCode, ms: Date.now() - started, json });
      });
    });
    req.on("error", reject);
    req.setTimeout(8000, () => req.destroy(new Error("timeout")));
  });
}

async function main() {
  const rows = await query(
    `SELECT id, username, role, institution_id FROM users
     WHERE role = 'SUPER_SYSTEM_DEVELOPER' AND is_active = 1 LIMIT 1`
  );
  if (!rows.length) throw new Error("No SSD user found");
  const u = rows[0];
  const secret = String(process.env.JWT_SECRET || "iims-dev-insecure-secret-change-in-production").trim();
  const token = jwt.sign(
    { id: u.id, username: u.username, role: u.role, institution_id: u.institution_id },
    secret,
    { expiresIn: "1h" }
  );
  const paths = [
    "/api/enterprise/dashboard/stats",
    "/api/enterprise/system-health",
    "/api/enterprise/security-summary",
    "/api/enterprise/national-analytics",
    "/api/enterprise/institutions?limit=20"
  ];
  console.log(`=== Enterprise dashboard auth test (${BASE}) ===`);
  let ok = true;
  for (const path of paths) {
    const r = await fetchJson(path, token);
    const pass = r.status === 200 && r.ms < 2000;
    if (!pass) ok = false;
    console.log(`${pass ? "OK" : "FAIL"} ${r.status} ${r.ms}ms ${path}`);
    if (r.json && path.includes("stats")) {
      console.log(
        `   inst=${r.json.institutions?.total} learners=${r.json.learners} online=${r.json.onlineNow} parents=${r.json.parents}`
      );
    }
  }
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
