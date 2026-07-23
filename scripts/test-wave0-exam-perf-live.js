#!/usr/bin/env node
"use strict";

/**
 * Local/live integration probe for GET /api/dashboard/exam/performance (Wave 0).
 * Usage: node scripts/test-wave0-exam-perf-live.js [institutionId]
 */

require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const jwt = require("jsonwebtoken");
const http = require("http");
const { query } = require("../src/config/db");

const secret = process.env.JWT_SECRET || "";
const port = Number(process.env.PORT || 5002);
const host = process.env.WAVE0_PROBE_HOST || "127.0.0.1";
const targets = process.argv.slice(2).map(Number).filter(Boolean).length
  ? process.argv.slice(2).map(Number).filter(Boolean)
  : [3, 4];

async function activeUserFor(institutionId) {
  const rows = await query(
    `SELECT id, full_name, role FROM users
     WHERE institution_id = ? AND COALESCE(is_active, 1) = 1
     ORDER BY id ASC LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  return rows[0] || null;
}

function probe(user, institutionId, label) {
  return new Promise((resolve) => {
    const token = jwt.sign(
      {
        id: user.id,
        role: user.role || "HEAD_OF_INSTITUTION",
        institution_id: institutionId,
        full_name: user.full_name || "Test"
      },
      secret,
      { expiresIn: "1h" }
    );
    const req = http.get(
      {
        hostname: host,
        port,
        path: "/api/dashboard/exam/performance?fresh=1",
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Forwarded-Proto": "https"
        },
        timeout: 90000
      },
      (res) => {
        let body = "";
        res.on("data", (c) => { body += c; });
        res.on("end", () => {
          let parsed = null;
          try { parsed = JSON.parse(body); } catch (_) {}
          resolve({
            label,
            institutionId,
            status: res.statusCode,
            ok: res.statusCode === 200,
            isJoelBug: /isJoel is not defined/i.test(body),
            pending: Boolean(parsed?.pending),
            schoolMean: parsed?.schoolMean ?? parsed?.currentExam?.schoolMean ?? null,
            gradeCount: Array.isArray(parsed?.byGrade) ? parsed.byGrade.length : 0,
            errText: String(parsed?.error || parsed?.details || body || "").slice(0, 200)
          });
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      resolve({ label, institutionId, status: 0, ok: false, isJoelBug: false, errText: "timeout" });
    });
    req.on("error", (e) => {
      resolve({ label, institutionId, status: 0, ok: false, isJoelBug: false, errText: e.message });
    });
  });
}

(async () => {
  const results = [];
  for (const instId of targets) {
    const user = await activeUserFor(instId);
    if (!user) {
      results.push({ institutionId: instId, ok: false, errText: "no active user", isJoelBug: false, status: 0 });
      continue;
    }
    results.push(await probe(user, instId, `inst-${instId}`));
  }
  for (const r of results) {
    console.log(JSON.stringify(r));
  }
  const allOk = results.every((r) => r.ok && !r.isJoelBug);
  process.exit(allOk ? 0 : 1);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
