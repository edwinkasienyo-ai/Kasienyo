#!/usr/bin/env node
"use strict";
/**
 * VPS smoke test — exam v2 merit snapshot + scoped marks entry API (authenticated).
 * Usage: node scripts/test-exam-v2-vps.js [batchId] [institutionId]
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const http = require("http");
const jwt = require("jsonwebtoken");
const mysql = require("mysql2/promise");

const baseHost = "127.0.0.1";
const basePort = Number(process.env.PORT || 5002);
const batchId = Number(process.argv[2] || process.env.EXAM_BATCH_ID || 56);
const institutionId = Number(process.argv[3] || process.env.INSTITUTION_ID || 3);
const secret = process.env.JWT_SECRET || "";

async function activeUserFor(instId) {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });
  try {
    const [rows] = await c.query(
      `SELECT id, full_name, role FROM users
       WHERE institution_id = ? AND COALESCE(is_active, 1) = 1 ORDER BY id ASC LIMIT 1`,
      [instId]
    );
    return rows[0] || null;
  } finally {
    await c.end();
  }
}

function tokenFor(user, instId) {
  return jwt.sign(
    { id: user.id, role: user.role || "HEAD_OF_INSTITUTION_2", institution_id: instId, full_name: user.full_name || "Test" },
    secret,
    { expiresIn: "1h" }
  );
}

function fetchJson(path, token, opts = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: baseHost,
      port: basePort,
      path,
      method: opts.method || "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        "X-Forwarded-Proto": "https",
        ...(opts.headers || {})
      },
      timeout: opts.timeoutMs || 120000
    }, (res) => {
      let body = "";
      res.on("data", (c) => { body += c; });
      res.on("end", () => {
        let data = {};
        try { data = JSON.parse(body); } catch (_) { data = { raw: body.slice(0, 500) }; }
        resolve({ status: res.statusCode, data });
      });
    });
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

async function main() {
  console.log(`IMIS exam v2 test — ${baseHost}:${basePort} batch=${batchId} institution=${institutionId}`);
  const user = await activeUserFor(institutionId);
  if (!user) {
    console.error("No active user for institution", institutionId);
    process.exit(1);
  }
  const token = tokenFor(user, institutionId);
  const t0 = Date.now();

  const marks = await fetchJson(
    `/api/exam-engine/workflow/marks/entry?batch_id=${batchId}&grade=Grade%209&limit=5`,
    token
  );
  const markCount = Array.isArray(marks.data?.items) ? marks.data.items.length : 0;
  console.log(`marks/entry scoped: HTTP ${marks.status} items=${markCount} (${Date.now() - t0}ms)`);

  const snap = await fetchJson(`/api/exam-engine/workflow/merit/${batchId}/snapshot`, token);
  const entries = snap.data?.list_json?.entries?.length ?? snap.data?.entry_count ?? 0;
  console.log(`merit/snapshot: HTTP ${snap.status} entries=${entries} source=${snap.data?.source || "n/a"} (${Date.now() - t0}ms)`);
  if (snap.data?.error) console.log("  error:", snap.data.error);

  const snap2 = await fetchJson(`/api/exam-engine/workflow/merit/${batchId}/snapshot`, token);
  console.log(`merit/snapshot cached: HTTP ${snap2.status} (${Date.now() - t0}ms)`);

  const ok = marks.status === 200 && snap.status === 200;
  console.log(ok ? "\nEXAM_V2_TEST_OK" : "\nEXAM_V2_TEST_FAIL");
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
