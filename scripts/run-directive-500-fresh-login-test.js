#!/usr/bin/env node
"use strict";
/**
 * Part D — 500 distinct fresh-password login path (bcrypt + HTTP).
 * Usage: node scripts/run-directive-500-fresh-login-test.js [baseUrl] [count] [--seed] [--cleanup]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcrypt");
const { query } = require("../src/config/db");

const BASE_URL = (process.argv[2] || process.env.IMIS_BASE_URL || `http://127.0.0.1:${process.env.PORT || 5080}`).replace(/\/$/, "");
const COUNT = Math.min(500, Math.max(1, Number(process.argv[3] || 500)));
const SEED = process.argv.includes("--seed");
const CLEANUP = process.argv.includes("--cleanup");
const INSTITUTION_ID = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const INSTITUTION_CODE = String(process.env.TEST_INSTITUTION_CODE || "042/CS/001").trim();
const REPORT_PATH = path.join(__dirname, "reports", "directive-500-fresh-login-test.json");
const TEMP_PREFIX = "loadtest_login_";
const TEMP_PASSWORD = "LoadTest@500!";

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

async function fetchCsrf() {
  const res = await fetch(`${BASE_URL}/api/csrf-token`);
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return {
    token: (await res.json().catch(() => ({}))).csrf_token || "",
    cookie: setCookie.map((c) => c.split(";")[0]).join("; ")
  };
}

async function httpLogin(username, password, csrf) {
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json"
  };
  if (csrf?.token) {
    headers["x-csrf-token"] = csrf.token;
    if (csrf.cookie) headers.Cookie = csrf.cookie;
  }
  const started = Date.now();
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      username,
      password,
      portal_role: "TEACHER",
      institution_code: INSTITUTION_CODE
    })
  });
  let payload = {};
  try {
    payload = await res.json();
  } catch (_) {
    payload = {};
  }
  let ms = Date.now() - started;
  if (res.status >= 200 && res.status < 300 && payload?.otp_sent && (payload?.dev_otp || payload?.login_otp)) {
    const otp = String(payload.dev_otp || payload.login_otp || "").trim();
    const verifyStarted = Date.now();
    const verifyRes = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
      method: "POST",
      headers,
      body: JSON.stringify({ username, otp })
    });
    ms += Date.now() - verifyStarted;
    try {
      payload = await verifyRes.json();
    } catch (_) {
      payload = {};
    }
    return { status: verifyRes.status, ms, payload, otp_completed: true };
  }
  return { status: res.status, ms, payload, otp_completed: false };
}

async function seedUsers(count) {
  const hash = await bcrypt.hash(TEMP_PASSWORD, 10);
  const created = [];
  for (let i = 0; i < count; i += 1) {
    const username = `${TEMP_PREFIX}${Date.now()}_${i}`;
    const result = await query(
      `INSERT INTO users (username, password_hash, role, institution_id, full_name, is_active, must_change_password, failed_login_attempts)
       VALUES (?, ?, 'TEACHER', ?, ?, 1, 0, 0)`,
      [username, hash, INSTITUTION_ID, `Load Test ${i}`]
    );
    created.push({ id: result.insertId, username });
  }
  return created;
}

async function cleanupUsers() {
  await query(
    `DELETE FROM users WHERE institution_id = ? AND username LIKE ?`,
    [INSTITUTION_ID, `${TEMP_PREFIX}%`]
  );
}

async function main() {
  let users = [];
  if (SEED) {
    if (CLEANUP) await cleanupUsers();
    users = await seedUsers(COUNT);
  } else {
    users = await query(
      `SELECT id, username, password_hash FROM users
       WHERE institution_id = ? AND is_active = 1 AND is_suspended = 0 AND must_change_password = 0
         AND role = 'TEACHER'
       ORDER BY id ASC LIMIT ${COUNT}`,
      [INSTITUTION_ID]
    );
    if (users.length < COUNT) {
      console.warn(`Only ${users.length} teacher users available; seed with --seed for full ${COUNT}.`);
    }
  }

  if (!users.length) {
    console.error("No users for fresh login test. Run with --seed.");
    process.exit(1);
  }

  const bcryptLatencies = [];
  const bcryptStarted = Date.now();
  await Promise.all(
    users.map(async (u) => {
      const started = Date.now();
      await bcrypt.compare(TEMP_PASSWORD, u.password_hash || "");
      bcryptLatencies.push(Date.now() - started);
    })
  );
  const bcryptElapsed = Date.now() - bcryptStarted;

  const csrf = await fetchCsrf();
  const loginLatencies = [];
  let loginOk = 0;
  let loginFail = 0;
  const buckets = { ok_200: 0, rate_limit_429: 0, auth_401: 0, password_403: 0, other: 0 };
  const sampleErrors = [];

  const loginStarted = Date.now();
  if (SEED) {
    await Promise.all(
      users.map(async (u) => {
        const r = await httpLogin(u.username, TEMP_PASSWORD, csrf);
        loginLatencies.push(r.ms);
        if (r.status >= 200 && r.status < 300 && r.payload?.token) {
          loginOk += 1;
          buckets.ok_200 += 1;
        } else {
          loginFail += 1;
          if (r.status === 429) buckets.rate_limit_429 += 1;
          else if (r.status === 401) buckets.auth_401 += 1;
          else if (r.status === 403) buckets.password_403 += 1;
          else buckets.other += 1;
          if (sampleErrors.length < 5) {
            sampleErrors.push({ status: r.status, error: r.payload?.error || r.payload?.message, username: u.username });
          }
        }
      })
    );
  }
  const loginElapsed = Date.now() - loginStarted;

  if (SEED && CLEANUP) {
    await cleanupUsers();
  }

  const report = {
    generated_at: new Date().toISOString(),
    base_url: BASE_URL,
    institution_id: INSTITUTION_ID,
    institution_code: INSTITUTION_CODE,
    users_tested: users.length,
    seeded: SEED,
    cleaned_up: SEED && CLEANUP,
    bcrypt_phase: {
      elapsed_ms: bcryptElapsed,
      concurrent: users.length,
      latency_ms: {
        p50: percentile(bcryptLatencies, 50),
        p95: percentile(bcryptLatencies, 95),
        max: bcryptLatencies.length ? Math.max(...bcryptLatencies) : 0
      }
    },
    login_phase: {
      note: SEED
        ? "Concurrent POST /api/auth/login with distinct seeded users (fresh bcrypt path)."
        : "HTTP login skipped — run with --seed for full Part D login path.",
      skipped: !SEED,
      elapsed_ms: loginElapsed,
      ok: loginOk,
      failures: loginFail,
      buckets,
      latency_ms: {
        p50: percentile(loginLatencies, 50),
        p95: percentile(loginLatencies, 95),
        max: loginLatencies.length ? Math.max(...loginLatencies) : 0
      },
      sample_errors: sampleErrors
    },
    hung: buckets.other > users.length * 0.1 && loginOk === 0 && buckets.rate_limit_429 < users.length
  };

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.hung ? 1 : 0);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
