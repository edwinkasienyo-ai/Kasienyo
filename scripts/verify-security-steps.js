#!/usr/bin/env node
"use strict";
/** Local security step verification — run against localhost:5080 */
const BASE = process.env.IMIS_VERIFY_BASE || "http://127.0.0.1:5080";

async function req(method, path, body, headers = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) { /* */ }
  return { status: res.status, json, text: text.slice(0, 300) };
}

async function main() {
  const results = [];

  // Step 2 — listAttemptsByIncident (direct service, no HTTP)
  try {
    const { listAttemptsByIncident } = require("../src/services/loginAttemptLogger");
    const rows = await listAttemptsByIncident("test-incident-verify", { limit: 5 });
    results.push({ step: 2, test: "listAttemptsByIncident", pass: Array.isArray(rows), detail: `returned ${rows.length} rows (no clauses ReferenceError)` });
  } catch (err) {
    results.push({ step: 2, test: "listAttemptsByIncident", pass: false, detail: err.message });
  }

  // Step 5 — login rate limit (use low threshold via env not available — fire 35 bad logins)
  let rateLimited = false;
  for (let i = 0; i < 35; i += 1) {
    const r = await req("POST", "/api/auth/login", {
      institution_code: "999/XX/999",
      username: `RATELIMIT${i}`,
      password: "wrong-password-xyz"
    });
    if (r.status === 429) {
      rateLimited = true;
      results.push({ step: 5, test: "loginIpLimiter", pass: true, detail: `429 after ${i + 1} attempts: ${r.json?.error || r.text}` });
      break;
    }
  }
  if (!rateLimited) {
    results.push({ step: 5, test: "loginIpLimiter", pass: false, detail: "No 429 after 35 failed attempts — server may need restart with updated loginIpLimiter" });
  }

  // Step 1 — unauthenticated upload
  const uploadNoToken = await req("POST", "/api/public/admission-documents/upload", {});
  results.push({
    step: 1,
    test: "upload without token",
    pass: uploadNoToken.status === 401,
    detail: `${uploadNoToken.status} ${uploadNoToken.text}`
  });

  // Step 4/7 — failed login logged
  const failLogin = await req("POST", "/api/auth/login", {
    institution_code: "043/CS/001",
    username: "VERIFY_FAIL_USER",
    password: "definitely-wrong-password"
  });
  results.push({
    step: 7,
    test: "failed login HTTP",
    pass: failLogin.status >= 400,
    detail: `${failLogin.status} ${failLogin.text}`
  });

  try {
    const { query } = require("../src/config/db");
    const [row] = await query(
      `SELECT username, ip_address, failure_reason, success, created_at
       FROM login_attempts WHERE username = 'VERIFY_FAIL_USER' ORDER BY created_at DESC LIMIT 1`
    );
    results.push({
      step: 7,
      test: "login_attempts row",
      pass: Boolean(row && row.success === 0),
      detail: row ? JSON.stringify(row) : "no row found"
    });
  } catch (err) {
    results.push({ step: 7, test: "login_attempts row", pass: false, detail: err.message });
  }

  // Step 9 — DSR placeholder
  const dsr = await req("POST", "/api/public/data-subject-requests", {
    institution_id: 3,
    request_type: "access",
    requester_name: "Test Parent",
    requester_email: "test@example.com",
    requester_relationship: "parent_guardian"
  });
  results.push({
    step: 9,
    test: "DSR due_by_pending",
    pass: dsr.status === 201 && dsr.json?.due_by_pending === true,
    detail: `${dsr.status} ${JSON.stringify(dsr.json)}`
  });

  console.log(JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.pass);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
