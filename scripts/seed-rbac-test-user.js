#!/usr/bin/env node
"use strict";
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
/** Seed RBAC test user (academic-marks only) and verify finance endpoint returns 403. */
const { query } = require("../src/config/db");
const { hashPassword } = require("../src/utils/password");

const TEST_USER = "RBAC_TEST_ACADEMIC";
const TEST_PASS = "RbacTest!2026";
const INSTITUTION_ID = Number(process.env.RBAC_TEST_INSTITUTION_ID || 3);

async function main() {
  const [inst] = await query("SELECT id, institution_code FROM institutions WHERE id = ? LIMIT 1", [INSTITUTION_ID]);
  if (!inst) throw new Error(`Institution ${INSTITUTION_ID} not found`);

  const [existing] = await query(
    "SELECT id FROM users WHERE username = ? AND institution_id = ? LIMIT 1",
    [TEST_USER, INSTITUTION_ID]
  );

  let userId = existing?.id;
  if (!userId) {
    const hash = await hashPassword(TEST_PASS);
    const result = await query(
      `INSERT INTO users (institution_id, username, password_hash, full_name, role, is_active)
       VALUES (?, ?, ?, ?, 'TEACHER', 1)`,
      [INSTITUTION_ID, TEST_USER, hash, "RBAC Test Academic Only"]
    );
    userId = result.insertId;
    console.log("Created user", TEST_USER, "id", userId);
  } else {
    console.log("Reusing user", TEST_USER, "id", userId);
  }

  await query(
    `DELETE FROM module_access_grants WHERE user_id = ? AND institution_id = ?`,
    [userId, INSTITUTION_ID]
  );
  await query(
    `DELETE FROM user_module_access_overrides WHERE user_id = ?`,
    [userId]
  );
  await query(
    `INSERT INTO module_access_grants
      (institution_id, user_id, module_key, permission_key, approved, approval_note)
     VALUES (?, ?, 'academic-marks', 'ACCESS', 1, 'RBAC test seed — academic only')`,
    [INSTITUTION_ID, userId]
  );

  const base = process.env.IMIS_VERIFY_BASE || "http://127.0.0.1:5080";
  let token = null;
  const loginRes = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      institution_code: inst.institution_code,
      username: TEST_USER,
      password: TEST_PASS
    })
  });
  const loginJson = await loginRes.json().catch(() => ({}));
  token = loginJson.token || loginJson.access_token;
  if (!token) {
    const { issueToken } = require("../src/bootstrap/shared");
    token = issueToken({
      id: userId,
      role: "TEACHER",
      institution_id: INSTITUTION_ID,
      full_name: "RBAC Test Academic Only",
      username: TEST_USER,
      login_session_started_at: new Date().toISOString().slice(0, 19).replace("T", " ")
    });
    console.log("Login blocked (" + loginRes.status + ") — using signed JWT for RBAC test");
  }

  const financeRes = await fetch(`${base}/api/finance/invoices?institution_id=${INSTITUTION_ID}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const financeBody = await financeRes.text();
  console.log(JSON.stringify({
    login: loginRes.status,
    finance: { status: financeRes.status, body: financeBody.slice(0, 200) },
    pass: financeRes.status === 403 && /module|access|permission|denied|forbidden/i.test(financeBody)
  }, null, 2));
  process.exit(financeRes.status === 403 && /module|access|permission|denied|forbidden/i.test(financeBody) ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
