#!/usr/bin/env node
"use strict";
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });

const { query } = require("../src/config/db");
const { issueToken } = require("../src/bootstrap/shared");
const { hasModuleAccess } = require("../src/bootstrap/shared");
const { seedExistingLeadershipModuleGrants } = require("../src/services/leadershipModuleGrantService");

async function issueUserToken(userRow) {
  return issueToken({
    id: userRow.id,
    role: userRow.role,
    institution_id: userRow.institution_id,
    username: userRow.username,
    full_name: userRow.full_name,
    login_session_started_at: new Date().toISOString().slice(0, 19).replace("T", " ")
  });
}

async function api(base, token, path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) { /* */ }
  return { status: res.status, json, text: text.slice(0, 400) };
}

async function main() {
  const base = process.env.IMIS_VERIFY_BASE || "http://127.0.0.1:5080";
  const results = [];

  // Step 0 — leadership grants
  const seed = await seedExistingLeadershipModuleGrants();
  const leader = await query(
    `SELECT id, username, role, institution_id, full_name FROM users
     WHERE role IN ('HEAD_OF_INSTITUTION','HEAD_OF_INSTITUTION_2','DEPUTY_HEAD_OF_INSTITUTION')
       AND is_active = 1 AND must_change_password = 0
     ORDER BY FIELD(role,'HEAD_OF_INSTITUTION','HEAD_OF_INSTITUTION_2','DEPUTY_HEAD_OF_INSTITUTION')
     LIMIT 1`
  );
  if (leader[0]) {
    const grants = await query(
      `SELECT module_key FROM module_access_grants WHERE user_id = ? AND approved = 1`,
      [leader[0].id]
    );
    const token = await issueUserToken(leader[0]);
    const portal = await api(base, token, "/api/portal/current");
    const accessOk = await api(base, token, "/api/portal-access/grantable-modules");
    const allowed = portal.json?.allowed_modules || [];
    results.push({
      step: "0c-HOI-access",
      pass: portal.status === 200 &&
        (allowed.includes("access-control") || grants.some((g) => g.module_key === "access-control")) &&
        accessOk.status === 200,
      detail: { user: leader[0].username, role: leader[0].role, grants: grants.length, allowed: allowed.slice(0, 10), accessStatus: accessOk.status }
    });
  }

  // Step 1 — RBAC curl
  const rbacUser = await query(
    `SELECT u.id, u.username, u.role, u.institution_id, u.full_name, i.institution_code
     FROM users u JOIN institutions i ON i.id = u.institution_id
     WHERE u.username = 'RBAC_TEST_ACADEMIC' LIMIT 1`
  );
  if (rbacUser[0]) {
    const rbacToken = await issueUserToken(rbacUser[0]);
    const fin = await api(base, rbacToken, `/api/finance/invoices?institution_id=${rbacUser[0].institution_id}`);
    const hr = await api(base, rbacToken, `/api/hr/staff?institution_id=${rbacUser[0].institution_id}`);
    const exam = await api(base, rbacToken, "/api/admission/learners?limit=1");
    results.push({
      step: "1c-RBAC",
      pass: fin.status === 403 && hr.status === 403 && exam.status === 403,
      detail: { finance: fin.status, hr: hr.status, exam: exam.status, financeBody: fin.text.slice(0, 120) }
    });
  }

  // Step 2 — cross-tenant
  const insts = await query(`SELECT id FROM institutions WHERE is_active = 1 ORDER BY id LIMIT 2`);
  if (insts.length >= 2) {
    const userA = await query(
      `SELECT id, username, role, institution_id, full_name FROM users
       WHERE institution_id = ? AND is_active = 1 AND role = 'HEAD_OF_INSTITUTION' LIMIT 1`,
      [insts[0].id]
    );
    if (userA[0]) {
      const tokenA = await issueUserToken(userA[0]);
      const readB = await api(base, tokenA, `/api/learners?institution_id=${insts[1].id}`);
      const writeB = await api(base, tokenA, "/api/learners", {
        method: "POST",
        body: { institution_id: insts[1].id, full_name: "Tenant Test" }
      });
      const audit = await query(
        `SELECT action, details_json FROM activity_logs
         WHERE action = 'TENANT_SCOPE_VIOLATION'
         ORDER BY id DESC LIMIT 1`
      );
      results.push({
        step: "2c-tenant",
        pass: readB.status === 403 && writeB.status === 403 && audit.length > 0,
        detail: { read: readB.status, write: writeB.status, audit: audit[0] || null }
      });
    }
  }

  // Step 4 — failed login SSOT (trigger one fail then check login_attempts)
  await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ institution_code: "042/CS/001", username: "__verify_fail__", password: "wrong" })
  }).catch(() => {});
  const attempts = await query(
    `SELECT username, ip_address, created_at FROM login_attempts WHERE success = 0 ORDER BY id DESC LIMIT 1`
  );
  results.push({
    step: "4c-login-attempts",
    pass: attempts.length > 0,
    detail: attempts[0] || null
  });

  // Step 5 — guardian consent + profanity
  const consentReject = await api(base, null, "/api/public/online-admission-requests", {
    method: "POST",
    body: { institution_id: insts[0]?.id || 3, learner_full_name: "Test Learner", payload_json: {} }
  });
  const { checkText } = require("../src/services/contentModerationService");
  const profane = checkText("this is a damn test");
  results.push({
    step: "5a-consent-block",
    pass: consentReject.status === 400 && /consent/i.test(consentReject.text),
    detail: { status: consentReject.status, body: consentReject.text.slice(0, 120) }
  });
  results.push({
    step: "5b-profanity-filter",
    pass: profane.flagged === true,
    detail: profane
  });

  console.log(JSON.stringify({ seed, results }, null, 2));
  process.exit(results.every((r) => r.pass) ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
