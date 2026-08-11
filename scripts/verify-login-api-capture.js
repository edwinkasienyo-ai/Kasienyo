"use strict";

async function post(port, body) {
  const r = await fetch(`http://localhost:${port}/api/auth/verify-credentials`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const text = await r.text();
  console.log(r.status, body.username, body.institution_code, text.slice(0, 120));
}

(async () => {
  const port = Number(process.argv[2] || 5082);
  await post(port, { username: "952252", password: "wrong-password-test", institution_code: "254/SSD/001" });
  await post(port, { username: "FAKEUSER999", password: "x", institution_code: "254/SSD/001" });
  await post(port, { username: "952252", password: "x", institution_code: "999/INVALID/001" });
  const { query } = require("../src/config/db");
  const rows = await query(
    `SELECT username, institution_code, failure_reason, success, ip_address, created_at
     FROM login_attempts ORDER BY id DESC LIMIT 6`
  );
  console.log("\nRecent login_attempts:");
  console.table(rows);
  process.exit(0);
})();
