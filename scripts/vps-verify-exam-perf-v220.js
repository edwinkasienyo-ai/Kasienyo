#!/usr/bin/env node
/** Verify /api/dashboard/exam/performance returns 200 for Joel (3) and Wanyama (4). */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const jwt = require("jsonwebtoken");
const http = require("http");
const mysql = require("mysql2/promise");

const secret = process.env.JWT_SECRET || "";
const baseHost = "127.0.0.1";
const basePort = 5002;

async function activeUserFor(institutionId) {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });
  try {
    const [rows] = await c.query(
      `SELECT id, full_name, role FROM users
       WHERE institution_id = ? AND COALESCE(is_active, 1) = 1
       ORDER BY id ASC LIMIT 1`,
      [institutionId]
    );
    return rows[0] || null;
  } finally {
    await c.end();
  }
}

function tokenFor(user, institutionId) {
  return jwt.sign(
    {
      id: user.id,
      role: user.role || "HEAD_OF_INSTITUTION_2",
      institution_id: institutionId,
      full_name: user.full_name || "Test"
    },
    secret,
    { expiresIn: "1h" }
  );
}

function probe(user, institutionId, label) {
  return new Promise((resolve) => {
    const token = tokenFor(user, institutionId);
    const path = "/api/dashboard/exam/performance?fresh=1";
    const req = http.get(
      {
        hostname: baseHost,
        port: basePort,
        path,
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Forwarded-Proto": "https"
        },
        timeout: 90000
      },
      (res) => {
        let body = "";
        res.on("data", (c) => {
          body += c;
        });
        res.on("end", () => {
          let parsed = null;
          try {
            parsed = JSON.parse(body);
          } catch (_) {
            parsed = null;
          }
          const errText = String(parsed?.error || parsed?.details || body || "").slice(0, 200);
          resolve({
            label,
            institutionId,
            status: res.statusCode,
            ok: res.statusCode === 200,
            isJoelBug: /isJoel is not defined/i.test(body),
            pending: Boolean(parsed?.pending),
            schoolMean: parsed?.schoolMean ?? parsed?.currentExam?.schoolMean ?? null,
            gradeCount: Array.isArray(parsed?.byGrade)
              ? parsed.byGrade.length
              : Array.isArray(parsed?.currentExam?.byGrade)
                ? parsed.currentExam.byGrade.length
                : 0,
            errText
          });
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      resolve({ label, institutionId, status: 0, ok: false, errText: "timeout" });
    });
    req.on("error", (e) => {
      resolve({ label, institutionId, status: 0, ok: false, errText: e.message });
    });
  });
}

(async () => {
  const joelUser = await activeUserFor(3);
  const wanyamaUser = await activeUserFor(4);
  if (!joelUser || !wanyamaUser) {
    console.error("Missing active users", { joelUser, wanyamaUser });
    process.exit(1);
  }
  const results = await Promise.all([
    probe(joelUser, 3, "Joel Omino"),
    probe(wanyamaUser, 4, "Wanyama")
  ]);
  for (const r of results) {
    console.log(
      `[${r.label}] inst=${r.institutionId} http=${r.status} ok=${r.ok} isJoelBug=${r.isJoelBug} pending=${r.pending} grades=${r.gradeCount} mean=${r.schoolMean}`
    );
    if (!r.ok) console.log(`  err: ${r.errText}`);
  }
  const allOk = results.every((r) => r.ok && !r.isJoelBug);
  process.exit(allOk ? 0 : 1);
})();
