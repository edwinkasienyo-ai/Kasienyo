#!/usr/bin/env node
"use strict";
/**
 * Cross-tenant penetration test — all institution-scoped modules.
 * Run: node scripts/test-cross-tenant-access.js [baseUrl]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
const { query } = require("../src/config/db");

const BASE_URL = (process.argv[2] || process.env.IMIS_BASE_URL || `http://127.0.0.1:${process.env.PORT || 5080}`).replace(/\/$/, "");
const REPORT_PATH = path.join(__dirname, "reports", "cross-tenant-access-test.json");

function resolveJwtSecret() {
  const explicit = String(process.env.JWT_SECRET || "").trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV !== "production") return "iims-dev-insecure-secret-change-in-production";
  return "";
}

function mintToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role,
      institution_id: user.institution_id,
      full_name: user.full_name || user.name || user.username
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

async function api(token, method, urlPath, body, csrf) {
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
  if (body) headers["Content-Type"] = "application/json";
  if (csrf?.token) {
    headers["x-csrf-token"] = csrf.token;
    if (csrf.cookie) headers.Cookie = csrf.cookie;
  }
  const res = await fetch(`${BASE_URL}${urlPath}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let payload = null;
  try { payload = await res.json(); } catch { payload = {}; }
  return { status: res.status, body: payload };
}

async function pickInstitutionPair() {
  const actorInst = await query(
    `SELECT DISTINCT u.institution_id AS id FROM users u
     WHERE u.is_active = 1 AND u.is_suspended = 0
       AND u.role NOT IN ('SUPER_SYSTEM_DEVELOPER', 'SYSTEM_DEVELOPER', 'MOD', 'TSC')
     ORDER BY u.institution_id ASC LIMIT 1`
  );
  if (!actorInst.length) return null;
  const a = Number(actorInst[0].id);
  const otherInst = await query(
    `SELECT id FROM institutions WHERE id != ? AND is_active = 1 ORDER BY id ASC LIMIT 1`,
    [a]
  );
  if (!otherInst.length) return null;
  const b = Number(otherInst[0].id);
  const batchB = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND status != 'archived' ORDER BY id DESC LIMIT 1`,
    [b]
  );
  const batchA = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND status != 'archived' ORDER BY id DESC LIMIT 1`,
    [a]
  );
  return { a, b, batchB: Number(batchB[0]?.id || 0), batchA: Number(batchA[0]?.id || 0) };
}

async function pickTenantUser(institutionId, preferRole) {
  const roles = preferRole ? [preferRole] : ["HEAD_OF_INSTITUTION", "ADMIN", "TEACHER", "ICT_MANAGER"];
  for (const role of roles) {
    const rows = await query(
      `SELECT id, username, role, institution_id, full_name FROM users
       WHERE institution_id = ? AND is_active = 1 AND is_suspended = 0 AND role = ?
         AND must_change_password = 0
       ORDER BY id ASC LIMIT 1`,
      [institutionId, role]
    );
    if (rows[0]) return rows[0];
  }
  if (preferRole) return null;
  const fallback = await query(
    `SELECT id, username, role, institution_id, full_name FROM users
     WHERE institution_id = ? AND is_active = 1 AND is_suspended = 0
       AND role NOT IN ('SUPER_SYSTEM_DEVELOPER', 'SYSTEM_DEVELOPER', 'MOD', 'TSC')
     ORDER BY id ASC LIMIT 1`,
    [institutionId]
  );
  return fallback[0] || null;
}

function record(moduleResults, module, name, pass, detail) {
  moduleResults.push({ module, name, pass, detail });
}

async function testExamWorkflow(token, pair, csrf, out) {
  const tamper = await api(token, "GET", `/api/exam-engine/workflow/batches?institution_id=${pair.b}`);
  record(out, "exam-workflow", "Reject institution_id tampering (batches)", tamper.status === 403, {
    status: tamper.status, error: tamper.body?.error || tamper.body?.code
  });

  const own = await api(token, "GET", "/api/exam-engine/workflow/batches");
  record(out, "exam-workflow", "Own batches load", own.status === 200, { status: own.status });

  const ctx = await api(token, "GET", `/api/exam-engine/workflow/curriculum-context?institution_id=${pair.b}&grade=Grade%207`);
  record(out, "exam-workflow", "Reject institution_id tampering (curriculum)", ctx.status === 403, {
    status: ctx.status, error: ctx.body?.error || ctx.body?.code
  });

  if (pair.batchA) {
    const crossSave = await api(token, "POST", "/api/exam-engine/workflow/marks/bulk", {
      institution_id: pair.b,
      batch_id: pair.batchA,
      items: [{ batch_id: pair.batchA, learner_id: 1, learning_area: "Mathematics", grade: "Grade 7", stream: "Orange", marks: 50, idempotency_key: `x-${Date.now()}` }],
      idempotency_key: `x-bulk-${Date.now()}`
    }, csrf);
    record(out, "exam-workflow", "Reject cross-tenant marks save", crossSave.status === 403, {
      status: crossSave.status, error: crossSave.body?.error || crossSave.body?.code
    });
  }
}

async function testDashboard(token, pair, out) {
  const tamper = await api(token, "GET", `/api/dashboard/intelligence?institution_id=${pair.b}&scope=teacher`);
  record(out, "dashboard", "Reject institution_id tampering (intelligence)", tamper.status === 403, {
    status: tamper.status, error: tamper.body?.error || tamper.body?.code
  });
  const own = await api(token, "GET", "/api/dashboard/intelligence?scope=teacher");
  record(out, "dashboard", "Own intelligence loads", own.status === 200 || own.status === 403, {
    status: own.status,
    note: own.status === 403 ? "module access may block non-teacher role" : "ok"
  });
  const widgets = await api(token, "GET", `/api/dashboard/widgets?institution_id=${pair.b}`);
  record(out, "dashboard", "Reject institution_id tampering (widgets)", widgets.status === 403, {
    status: widgets.status, error: widgets.body?.error || widgets.body?.code
  });
}

async function testComms(token, pair, out) {
  const tamper = await api(token, "GET", `/api/comms/messages?institution_id=${pair.b}`);
  record(out, "communication", "Reject institution_id tampering (messages)", tamper.status === 403, {
    status: tamper.status, error: tamper.body?.error || tamper.body?.code
  });
  const own = await api(token, "GET", "/api/comms/dashboard/summary");
  record(out, "communication", "Own comms summary loads", own.status === 200 || own.status === 403, {
    status: own.status
  });
}

async function testSecurity(token, pair, out) {
  const tamper = await api(token, "GET", `/api/security/v527/dashboard?institution_id=${pair.b}`);
  record(out, "security-audit", "Reject institution_id tampering (v527 dashboard)", tamper.status === 403, {
    status: tamper.status, error: tamper.body?.error || tamper.body?.code
  });
  const own = await api(token, "GET", "/api/security/v527/dashboard");
  record(out, "security-audit", "Own security dashboard loads", own.status === 200 || own.status === 403, {
    status: own.status
  });
  const accounts = await api(token, "GET", `/api/security/accounts?institution_id=${pair.b}`);
  record(out, "security-audit", "Reject institution_id tampering (accounts)", accounts.status === 403, {
    status: accounts.status, error: accounts.body?.error || accounts.body?.code
  });
}

async function testFinance(token, pair, out) {
  const tamper = await api(token, "GET", `/api/finance/fee-status?institution_id=${pair.b}`);
  record(out, "finance", "Reject institution_id tampering (fee-status)", tamper.status === 403, {
    status: tamper.status, error: tamper.body?.error || tamper.body?.code
  });
  const own = await api(token, "GET", "/api/finance/fee-status");
  record(out, "finance", "Own finance fee-status loads", own.status === 200 || own.status === 403, {
    status: own.status
  });
}

async function testHr(token, pair, out) {
  const tamper = await api(token, "GET", `/api/staff-workforce/dashboard?institution_id=${pair.b}`);
  record(out, "hr", "Reject institution_id tampering (staff-workforce)", tamper.status === 403, {
    status: tamper.status, error: tamper.body?.error || tamper.body?.code
  });
  const own = await api(token, "GET", "/api/staff-workforce/health");
  record(out, "hr", "Own staff-workforce health loads", own.status === 200 || own.status === 403, {
    status: own.status,
    note: own.status === 403 ? "module access may block role" : "ok"
  });
}

const ROLE_MATRIX = ["HEAD_OF_INSTITUTION", "TEACHER", "DIRECTOR_OF_STUDIES"];

async function runRoleSuite(pair, role, csrf) {
  const userA = await pickTenantUser(pair.a, role);
  if (!userA) {
    return {
      role,
      skipped: true,
      reason: `No active ${role} for institution ${pair.a}`,
      passed: 0,
      total: 0,
      checks: []
    };
  }

  const token = mintToken(userA);
  const checks = [];
  await testExamWorkflow(token, pair, csrf, checks);
  await testDashboard(token, pair, checks);
  await testComms(token, pair, checks);
  await testSecurity(token, pair, checks);
  await testFinance(token, pair, checks);
  await testHr(token, pair, checks);

  const passed = checks.filter((c) => c.pass).length;
  return {
    role,
    skipped: false,
    actor_user_id: userA.id,
    actor_role: userA.role,
    passed,
    total: checks.length,
    all_passed: passed === checks.length,
    checks
  };
}

async function main() {
  const pair = await pickInstitutionPair();
  if (!pair) {
    console.error("Need at least two institutions for cross-tenant test");
    process.exit(1);
  }

  const csrf = await fetchCsrf();
  const roleResults = [];
  for (const role of ROLE_MATRIX) {
    roleResults.push(await runRoleSuite(pair, role, csrf));
  }

  const active = roleResults.filter((r) => !r.skipped);
  const checks = active.flatMap((r) => r.checks.map((c) => ({ ...c, actor_role: r.role })));
  const byModule = {};
  checks.forEach((c) => {
    if (!byModule[c.module]) byModule[c.module] = { passed: 0, total: 0, checks: [] };
    byModule[c.module].total += 1;
    if (c.pass) byModule[c.module].passed += 1;
    byModule[c.module].checks.push(c);
  });

  const passed = checks.filter((c) => c.pass).length;
  const report = {
    generated_at: new Date().toISOString(),
    base_url: BASE_URL,
    institution_a: pair.a,
    institution_b: pair.b,
    roles_tested: ROLE_MATRIX,
    role_results: roleResults,
    passed,
    total: checks.length,
    all_passed: active.length > 0 && active.every((r) => r.all_passed),
    modules: byModule,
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
