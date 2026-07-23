require("dotenv").config();
const { query } = require("../src/config/db");
const { hashPassword, verifyPassword } = require("../src/utils/password");

const USERNAME = process.argv[2] || "29645654";
const PASSWORD = process.argv[3] || "Sheeza@2015";

(async () => {
  const rows = await query(
    "SELECT id, username, role, password_hash FROM users WHERE username = ? LIMIT 1",
    [USERNAME]
  );
  if (!rows.length) {
    console.error(`User not found: ${USERNAME}`);
    process.exit(1);
  }
  const user = rows[0];
  const passwordHash = await hashPassword(PASSWORD);
  await query(
    `UPDATE users
     SET password_hash = ?,
         failed_login_attempts = 0,
         locked_until = NULL,
         last_failed_login_at = NULL,
         is_active = 1,
         is_suspended = 0,
         must_change_password = 0,
         password_expires_at = NULL
     WHERE id = ?`,
    [passwordHash, user.id]
  );
  const ok = await verifyPassword(PASSWORD, passwordHash);
  console.log(`Updated ${user.username} (${user.role}). Verify: ${ok ? "OK" : "FAILED"}`);
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
