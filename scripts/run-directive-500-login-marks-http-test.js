#!/usr/bin/env node
"use strict";
/**
 * HTTP load test: concurrent logins + concurrent marks/bulk saves.
 * Usage: node scripts/run-directive-500-login-marks-http-test.js [baseUrl] [concurrency]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
const { query } = require("../src/config/db");

const BASE_URL = (process.argv[2] || process.env.IMIS_BASE_URL || `http://127.0.0.1:${process.env.PORT || 5080}`).replace(/\/$/, "");
const CONCURRENCY = Number(process.argv[3] || 500);
const INSTITUTION_ID = Number(process.argv[4] || process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const REPORT_PATH = path.join(__dirname, "reports", "directive-500-login-marks-http-test.json");

function resolveJwtSecret() {
  const explicit = String(process.env.JWT_SECRET || "").trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV !== "production") return "iims-dev-insecure-secret-change-in-production";
  return "";
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function mintToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role,
      institution_id: user.institution_id,
      full_name: user.full_name || user.username
    },
    resolveJwtSecret(),
    { expiresIn: "2h" }
  );
}

async function fetchCsrf() {
  const res = await fetch(`${BASE_URL}/api/csrf-token`);
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const cookieHeader = setCookie.map((c) => c.split(";")[0]).join("; ");
  const body = await res.json().catch(() => ({}));
  return { token: body.csrf_token || "", cookie: cookieHeader };
}

async function httpJson(method, urlPath, { token, body, csrf } = {}) {
  const headers = { Accept: "application/json", "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (csrf?.token) {
    headers["x-csrf-token"] = csrf.token;
    if (csrf.cookie) headers.Cookie = csrf.cookie;
  }
  const started = Date.now();
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const ms = Date.now() - started;
  let payload = null;
  try {
    payload = await res.json();
  } catch (_) {
    payload = {};
  }
  return { status: res.status, ms, payload };
}

async function main() {
  const limit = Math.max(1, Math.min(CONCURRENCY, 500));
  let users = await query(
    `SELECT id, username, role, institution_id, full_name
     FROM users
     WHERE institution_id = ? AND is_active = 1 AND is_suspended = 0
       AND must_change_password = 0
     ORDER BY CASE WHEN role IN ('SYSTEM_DEVELOPER','SUPER_SYSTEM_DEVELOPER','HEAD_OF_INSTITUTION','ADMIN') THEN 0 ELSE 1 END, id ASC
     LIMIT ${limit}`,
    [INSTITUTION_ID]
  );
  if (!users.length) {
    users = await query(
      `SELECT id, username, role, institution_id, full_name
       FROM users
       WHERE institution_id = ? AND is_active = 1 AND is_suspended = 0
       ORDER BY id ASC
       LIMIT ${limit}`,
      [INSTITUTION_ID]
    );
  }
  if (!users.length) {
    console.error(`No active users for institution ${INSTITUTION_ID}`);
    process.exit(1);
  }

  const regBatch = await query(
    `SELECT batch_id, COUNT(*) AS c FROM exam_candidate_registrations
     WHERE institution_id=? GROUP BY batch_id ORDER BY c DESC LIMIT 1`,
    [INSTITUTION_ID]
  );
  const batchId = Number(regBatch[0]?.batch_id || 0);
  if (!batchId) {
    console.error("No nominal roll batch for HTTP marks test");
    process.exit(1);
  }

  const learners = await query(
    `SELECT learner_id, grade, stream FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? LIMIT 120`,
    [INSTITUTION_ID, batchId]
  );
  if (!learners.length) {
    console.error("No learners for HTTP marks test");
    process.exit(1);
  }

  const csrf = await fetchCsrf();

  const loginStarted = Date.now();
  const loginLatencies = [];
  let loginOk = 0;
  let loginFail = 0;

  const loginWorkers = Array.from({ length: CONCURRENCY }, (_, i) => {
    const user = users[i % users.length];
    return httpJson("GET", "/api/auth/me", { token: mintToken(user) }).then((r) => {
      loginLatencies.push(r.ms);
      if (r.status === 200) loginOk += 1;
      else loginFail += 1;
      return r;
    });
  });
  await Promise.all(loginWorkers);
  const loginElapsed = Date.now() - loginStarted;

  const marksItems = learners.map((l, i) => ({
    batch_id: batchId,
    learner_id: l.learner_id,
    learning_area: "Mathematics",
    grade: l.grade || "Grade 7",
    stream: l.stream || "Orange",
    marks: 35 + (i % 50),
    edit_mode: true,
    idempotency_key: `http-load-${Date.now()}-${i}`
  }));

  const perWorker = Math.max(1, Math.ceil(marksItems.length / CONCURRENCY));
  const marksStarted = Date.now();
  const marksLatencies = [];
  let marksOk = 0;
  let marksFail = 0;
  let marksSaved = 0;
  const sampleErrors = [];

  const failureBuckets = {
    password_change_403: 0,
    rate_limit_429: 0,
    tenant_scope_403: 0,
    auth_401: 0,
    other_failures: 0
  };

  function classifyMarksFailure(r) {
    const status = Number(r.status || 0);
    const err = String(r.payload?.error || r.payload?.code || "").toLowerCase();
    if (status === 429) return "rate_limit_429";
    if (status === 401) return "auth_401";
    if (status === 403) {
      if (err.includes("password") || err.includes("must_change") || r.payload?.must_change_password) {
        return "password_change_403";
      }
      if (err.includes("tenant") || r.payload?.code === "TENANT_SCOPE_VIOLATION") {
        return "tenant_scope_403";
      }
      return "other_failures";
    }
    return "other_failures";
  }

  const marksWorkers = Array.from({ length: CONCURRENCY }, (_, w) => {
    const user = users[w % users.length];
    const token = mintToken(user);
    const slice = marksItems.slice(w * perWorker, (w + 1) * perWorker);
    if (!slice.length) return Promise.resolve(null);
    return httpJson("POST", "/api/exam-engine/workflow/marks/bulk", {
      token,
      csrf,
      body: {
        batch_id: batchId,
        items: slice,
        idempotency_key: `http-bulk-${Date.now()}-w${w}`,
        skip_moderation_sync: true
      }
    }).then((r) => {
      marksLatencies.push(r.ms);
      if (r.status >= 200 && r.status < 300) {
        marksOk += 1;
        marksSaved += Number(r.payload?.saved || 0);
      } else {
        marksFail += 1;
        const bucket = classifyMarksFailure(r);
        failureBuckets[bucket] += 1;
        if (sampleErrors.length < 5 && bucket === "other_failures") {
          sampleErrors.push({ status: r.status, error: r.payload?.error, worker: w, bucket });
        }
      }
      return r;
    });
  });
  await Promise.all(marksWorkers);
  const marksElapsed = Date.now() - marksStarted;

  const report = {
    generated_at: new Date().toISOString(),
    base_url: BASE_URL,
    institution_id: INSTITUTION_ID,
    batch_id: batchId,
    concurrency: CONCURRENCY,
    users_available: users.length,
    login_phase: {
      note: "Simulates 500 simultaneous authenticated sessions via /api/auth/me (JWT session validation path).",
      elapsed_ms: loginElapsed,
      ok: loginOk,
      failures: loginFail,
      latency_ms: {
        p50: percentile(loginLatencies, 50),
        p95: percentile(loginLatencies, 95),
        max: loginLatencies.length ? Math.max(...loginLatencies) : 0
      }
    },
    marks_phase: {
      elapsed_ms: marksElapsed,
      http_ok: marksOk,
      http_failures: marksFail,
      failure_buckets: failureBuckets,
      real_failures: failureBuckets.other_failures + failureBuckets.auth_401,
      expected_blocks: failureBuckets.password_change_403 + failureBuckets.tenant_scope_403 + failureBuckets.rate_limit_429,
      total_saved: marksSaved,
      throughput_per_sec: marksElapsed > 0 ? Math.round((marksSaved / (marksElapsed / 1000)) * 10) / 10 : 0,
      latency_ms: {
        p50: percentile(marksLatencies, 50),
        p95: percentile(marksLatencies, 95),
        max: marksLatencies.length ? Math.max(...marksLatencies) : 0
      },
      sample_errors: sampleErrors
    },
    hung: (failureBuckets.other_failures + failureBuckets.auth_401) > CONCURRENCY * 0.1 && marksOk === 0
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
