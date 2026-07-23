#!/usr/bin/env node
"use strict";
/**
 * Sections 1+2 — login/lockout tenant integrity + JWT/logout/scope-switch pentest.
 * Run: node scripts/test-login-tenant-integrity.js [baseUrl]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
const { query } = require("../src/config/db");

const BASE_URL = (process.argv[2] || process.env.IMIS_BASE_URL || `http://127.0.0.1:${process.env.PORT || 5080}`).replace(/\/$/, "");
const REPORT_PATH = path.join(__dirname, "reports", "login-tenant-integrity-test.json");

function resolveJwtSecret() {
  const explicit = String(process.env.JWT_SECRET || "").trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV !== "production") return "iims-dev-insecure-secret-change-in-production";
  return "";
}

function mintToken(user, overrides = {}) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role,
      institution_id: user.institution_id,
      full_name: user.full_name || user.username,
      ...overrides
    },
    resolveJwtSecret(),
    { expiresIn: "2h" }
  );
}

async function fetchCsrf() {
  const res = await fetch(`${BASE_URL}/api/csrf-token`);
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return { token: (await res.json().catch(() => ({}))).csrf_token || "", cookie: setCookie.map((c) => c.split(";")[0]).join("; ") };
}

async function http(method, urlPath, { token, body, csrf } = {}) {
  const headers = { Accept: "application/json" };
  if (body) headers["Content-Type"] = "application/json";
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
  let payload = {};
  try { payload = await res.json(); } catch { payload = {}; }
  return { status: res.status, body: payload, ms: Date.now() - started };
}

async function pickUser(institutionId, roles) {
  for (const role of roles) {
    const rows = await query(
      `SELECT id, username, role, institution_id, full_name FROM users
       WHERE institution_id = ? AND role = ? AND is_active = 1 AND is_suspended = 0
       ORDER BY id ASC LIMIT 1`,
      [institutionId, role]
    );
    if (rows[0]) return rows[0];
  }
  return null;
}

async function institutionCode(id) {
  const rows = await query(`SELECT institution_code FROM institutions WHERE id = ? LIMIT 1`, [id]);
  return rows[0]?.institution_code || "";
}

function record(out, name, pass, detail) {
  out.push({ name, pass, detail });
}

async function main() {
  const instA = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
  const instBRows = await query(`SELECT id FROM institutions WHERE id != ? AND is_active = 1 ORDER BY id ASC LIMIT 1`, [instA]);
  const instB = Number(instBRows[0]?.id || 1);
  const hoi = await pickUser(instA, ["HEAD_OF_INSTITUTION"]);
  if (!hoi) {
    console.error("No HOI user for login integrity test");
    process.exit(1);
  }
  const codeA = await institutionCode(instA);
  const codeB = await institutionCode(instB);
  const csrf = await fetchCsrf();
  const checks = [];

  const before = await query(
    `SELECT failed_login_attempts, locked_until FROM users WHERE id = ? AND institution_id = ?`,
    [hoi.id, hoi.institution_id]
  );
  const attemptsBefore = Number(before[0]?.failed_login_attempts || 0);

  const wrongInstLogin = await http("POST", "/api/auth/login", {
    body: {
      username: hoi.username,
      password: "definitely-wrong-password-for-pentest",
      portal_role: "HEAD_OF_INSTITUTION",
      institution_code: codeB
    }
  });
  record(checks, "Wrong institution code rejects login", wrongInstLogin.status === 401 || wrongInstLogin.status === 423, {
    status: wrongInstLogin.status,
    error_code: wrongInstLogin.body?.error_code,
    field: wrongInstLogin.body?.field
  });

  const afterWrongInst = await query(
    `SELECT failed_login_attempts FROM users WHERE id = ? AND institution_id = ?`,
    [hoi.id, hoi.institution_id]
  );
  const attemptsAfterWrongInst = Number(afterWrongInst[0]?.failed_login_attempts || 0);
  record(checks, "Lockout counter unchanged after wrong-institution login attempt", attemptsAfterWrongInst === attemptsBefore, {
    before: attemptsBefore,
    after: attemptsAfterWrongInst
  });

  const wrongPassRightInst = await http("POST", "/api/auth/login", {
    body: {
      username: hoi.username,
      password: "definitely-wrong-password-for-pentest-2",
      portal_role: "HEAD_OF_INSTITUTION",
      institution_code: codeA
    }
  });
  record(checks, "Wrong password with correct institution rejected", wrongPassRightInst.status === 401 || wrongPassRightInst.status === 423, {
    status: wrongPassRightInst.status
  });

  const afterWrongPass = await query(
    `SELECT failed_login_attempts FROM users WHERE id = ? AND institution_id = ?`,
    [hoi.id, hoi.institution_id]
  );
  record(checks, "Lockout counter increments only for scoped institution user", Number(afterWrongPass[0]?.failed_login_attempts || 0) > attemptsBefore, {
    before: attemptsBefore,
    after: Number(afterWrongPass[0]?.failed_login_attempts || 0)
  });

  const forged = jwt.sign(
    { id: hoi.id, username: hoi.username, role: "SUPER_SYSTEM_DEVELOPER", institution_id: instB, full_name: hoi.full_name },
    "wrong-secret-not-the-server-key",
    { expiresIn: "1h" }
  );
  const forgedRes = await http("GET", "/api/auth/me", { token: forged });
  record(checks, "Forged JWT signature rejected", forgedRes.status === 401 || forgedRes.status === 403, {
    status: forgedRes.status
  });

  const tampered = mintToken(hoi, { institution_id: instB, role: "SUPER_SYSTEM_DEVELOPER" });
  const tamperedRes = await http("GET", "/api/auth/me", { token: tampered });
  record(checks, "JWT institution_id tamper rejected at auth", [401, 403, 404].includes(tamperedRes.status), {
    status: tamperedRes.status,
    error: tamperedRes.body?.error
  });

  const hoiToken = mintToken(hoi);
  const switchRes = await http("POST", "/api/portal/switch-institution", {
    token: hoiToken,
    csrf,
    body: { institution_id: instB }
  });
  record(checks, "Non-oversight user cannot scope-switch", switchRes.status === 403, {
    status: switchRes.status,
    error: switchRes.body?.error
  });

  const validToken = mintToken(hoi);
  const meBefore = await http("GET", "/api/auth/me", { token: validToken });
  record(checks, "Valid JWT accepted before logout", meBefore.status === 200, { status: meBefore.status });

  const logoutRes = await http("POST", "/api/auth/logout", { token: validToken, csrf });
  record(checks, "Logout succeeds", logoutRes.status === 200, { status: logoutRes.status });

  const meAfter = await http("GET", "/api/auth/me", { token: validToken });
  record(checks, "Token revoked server-side after logout", meAfter.status === 403 || meAfter.status === 401, {
    status: meAfter.status,
    error: meAfter.body?.error
  });

  const passed = checks.filter((c) => c.pass).length;
  const report = {
    generated_at: new Date().toISOString(),
    base_url: BASE_URL,
    institution_a: instA,
    institution_b: instB,
    institution_a_code: codeA,
    institution_b_code: codeB,
    actor: { id: hoi.id, role: hoi.role },
    passed,
    total: checks.length,
    all_passed: passed === checks.length,
    checks
  };

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.all_passed ? 0 : 1);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
