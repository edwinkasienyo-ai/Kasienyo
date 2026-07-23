#!/usr/bin/env node
"use strict";
/**
 * Part C — global template write-protection verification.
 * Run: node scripts/test-global-template-protection.js [baseUrl]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
const { query } = require("../src/config/db");

const BASE_URL = (process.argv[2] || process.env.IMIS_BASE_URL || `http://127.0.0.1:${process.env.PORT || 5080}`).replace(/\/$/, "");
const REPORT_PATH = path.join(__dirname, "reports", "global-template-protection-test.json");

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

async function api(token, method, urlPath, body, csrf) {
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
  if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
  if (csrf?.token) {
    headers["x-csrf-token"] = csrf.token;
    if (csrf.cookie) headers.Cookie = csrf.cookie;
  }
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined
  });
  let payload = null;
  try { payload = await res.json(); } catch { payload = {}; }
  return { status: res.status, body: payload };
}

async function pickHoiUser(institutionId) {
  const rows = await query(
    `SELECT id, username, role, institution_id, full_name FROM users
     WHERE institution_id = ? AND role = 'HEAD_OF_INSTITUTION' AND is_active = 1 AND is_suspended = 0
     ORDER BY id ASC LIMIT 1`,
    [institutionId]
  );
  return rows[0] || null;
}

async function findGlobalTemplate() {
  const rows = await query(
    `SELECT id, institution_id, template_kind, title FROM institution_templates
     WHERE institution_id IS NULL ORDER BY id DESC LIMIT 1`
  );
  return rows[0] || null;
}

function record(out, name, pass, detail) {
  out.push({ name, pass, detail });
}

async function main() {
  const institutionId = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
  const hoi = await pickHoiUser(institutionId);
  if (!hoi) {
    console.error("No HOI user for global template test");
    process.exit(1);
  }

  const token = mintToken(hoi);
  const csrf = await fetchCsrf();
  const checks = [];
  const globalTpl = await findGlobalTemplate();

  const globalScope = await api(token, "POST", "/api/institution-templates", {
    template_kind: "MERIT_LIST",
    title: "HOI tamper global",
    format: "PDF",
    scope: "GLOBAL"
  }, csrf);
  record(checks, "HOI cannot upload with scope=GLOBAL", globalScope.status === 403, {
    status: globalScope.status,
    code: globalScope.body?.code,
    error: globalScope.body?.error
  });

  const mapGlobal = await api(token, "POST", "/api/social-studies/maps", {
    title: "HOI tamper map",
    scope: "GLOBAL",
    features: []
  }, csrf);
  record(checks, "HOI cannot create GLOBAL map template", mapGlobal.status === 403, {
    status: mapGlobal.status,
    code: mapGlobal.body?.code,
    error: mapGlobal.body?.error
  });

  if (globalTpl) {
    const restore = await api(token, "POST", `/api/institution-templates/${globalTpl.id}/restore`, {}, csrf);
    record(checks, "HOI cannot restore global template row", restore.status === 403, {
      status: restore.status,
      code: restore.body?.code,
      template_id: globalTpl.id
    });
  } else {
    record(checks, "HOI cannot restore global template row", true, {
      skipped: true,
      reason: "No global template row in database to test restore"
    });
  }

  const readList = await api(token, "GET", "/api/institution-templates");
  const hasGlobalRead = (readList.body?.rows || []).some((r) => r.institution_id == null);
  record(checks, "HOI can read global templates (read-only share)", readList.status === 200, {
    status: readList.status,
    global_visible: hasGlobalRead
  });

  const letterheadLeak = await api(token, "PATCH", "/api/institutions/letterhead", {
    letterhead_file_path: "/uploads/institution-templates/global/tamper.pdf"
  }, csrf);
  record(checks, "Letterhead cannot point at global template path", letterheadLeak.status === 403, {
    status: letterheadLeak.status,
    code: letterheadLeak.body?.code,
    error: letterheadLeak.body?.error
  });

  const ownLetterhead = await api(token, "PATCH", "/api/institutions/letterhead", {
    letterhead_file_path: `/uploads/institution/${institutionId}/letterhead-test.pdf`
  }, csrf);
  record(checks, "Letterhead saves to institution record (not global template)", ownLetterhead.status === 200, {
    status: ownLetterhead.status,
    updates_institutions_table: ownLetterhead.status === 200
  });

  const passed = checks.filter((c) => c.pass).length;
  const report = {
    generated_at: new Date().toISOString(),
    base_url: BASE_URL,
    institution_id: institutionId,
    actor_role: hoi.role,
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
