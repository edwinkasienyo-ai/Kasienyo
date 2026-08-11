"use strict";

/**
 * Verifies login_attempts table wiring (schema, insert, query, no password columns).
 * Run: node scripts/verify-login-attempts-e2e.js
 */
const { query } = require("../src/config/db");
const {
  ensureLoginAttemptsTable,
  recordAttempt,
  listLoginAttempts,
  humanizeFailureReason
} = require("../src/services/loginAttemptLogger");

async function main() {
  await ensureLoginAttemptsTable();
  const columns = await query(`SHOW COLUMNS FROM login_attempts`);
  const names = columns.map((c) => c.Field);
  const forbidden = names.filter((n) => /password/i.test(n));
  if (forbidden.length) {
    throw new Error(`Forbidden password-related columns found: ${forbidden.join(", ")}`);
  }
  console.log("[ok] login_attempts schema — no password columns");
  console.log("[info] columns:", names.join(", "));

  const before = await query(`SELECT COUNT(*) AS c FROM login_attempts`);
  const beforeCount = Number(before[0]?.c || 0);
  console.log(`[info] rows before test: ${beforeCount}`);

  const testUser = `E2E_${Date.now().toString().slice(-6)}`;
  await recordAttempt({
    username: testUser,
    institution_code: "0001",
    institution_id: 2,
    attempted_role: "ADMIN",
    success: false,
    failure_reason: "wrong_password",
    ip_address: "127.0.0.1",
    user_agent: "verify-login-attempts-e2e"
  });
  await recordAttempt({
    username: testUser,
    institution_code: "0001",
    institution_id: 2,
    attempted_role: "ADMIN",
    success: true,
    failure_reason: "success",
    ip_address: "127.0.0.1",
    user_agent: "verify-login-attempts-e2e",
    otp_method: "email"
  });

  const failed = await listLoginAttempts({
    institutionId: 2,
    institutionCode: "0001",
    success: false,
    username: testUser,
    limit: 5
  });
  const success = await listLoginAttempts({
    institutionId: 2,
    institutionCode: "0001",
    success: true,
    username: testUser,
    limit: 5
  });

  if (!failed.length) throw new Error("Expected failed attempt row not found");
  if (!success.length) throw new Error("Expected success attempt row not found");

  console.log("[ok] failed attempt:", {
    username: failed[0].username,
    reason: failed[0].failure_reason,
    ip: failed[0].ip_address,
    at: failed[0].attempted_at
  });
  console.log("[ok] success attempt:", {
    username: success[0].username,
    reason: success[0].failure_reason,
    otp: success[0].otp_method,
    at: success[0].attempted_at
  });
  console.log("[ok] humanize:", humanizeFailureReason("wrong_password"));

  const after = await query(`SELECT COUNT(*) AS c FROM login_attempts`);
  console.log(`[info] rows after test: ${Number(after[0]?.c || 0)} (+${Number(after[0]?.c || 0) - beforeCount})`);
  console.log("[done] login_attempts e2e verification passed");
  process.exit(0);
}

main().catch((err) => {
  console.error("[fail]", err.message);
  process.exit(1);
});
