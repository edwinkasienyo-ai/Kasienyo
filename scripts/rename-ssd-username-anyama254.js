"use strict";

/**
 * Rename Super System Developer login from 952252 → ANYAMA254 (DB + verification).
 * Run: node scripts/rename-ssd-username-anyama254.js
 * Then set in .env:
 *   SUPER_SYSTEM_DEVELOPER_USERNAMES=ANYAMA254
 *   PRIMARY_SUPER_SYSTEM_DEVELOPER_USERNAME=ANYAMA254
 *   SYSTEM_DEVELOPER_USERNAME=ANYAMA254
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });

const OLD_USERNAME = "952252";
const NEW_USERNAME = "ANYAMA254";
const { query } = require("../src/config/db");

async function main() {
  const rows = await query(
    `SELECT id, username, full_name, role, institution_id, is_active
     FROM users WHERE username IN (?, ?) ORDER BY id`,
    [OLD_USERNAME, NEW_USERNAME]
  ).catch(() => []);

  const oldRow = rows.find((r) => r.username === OLD_USERNAME);
  const newRow = rows.find((r) => r.username === NEW_USERNAME);

  if (!oldRow && newRow) {
    console.log(JSON.stringify({ ok: true, message: `Username already ${NEW_USERNAME}`, user_id: newRow.id }, null, 2));
    return;
  }

  if (!oldRow) {
    console.error(JSON.stringify({ ok: false, error: `User ${OLD_USERNAME} not found in database` }, null, 2));
    process.exitCode = 1;
    return;
  }

  if (newRow && Number(newRow.id) !== Number(oldRow.id)) {
    console.error(JSON.stringify({
      ok: false,
      error: `${NEW_USERNAME} already exists on a different account (id ${newRow.id}). Resolve manually before rename.`
    }, null, 2));
    process.exitCode = 1;
    return;
  }

  await query(`UPDATE users SET username = ? WHERE id = ?`, [NEW_USERNAME, oldRow.id]);
  const verify = await query(`SELECT id, username, full_name, role FROM users WHERE id = ?`, [oldRow.id]);
  console.log(JSON.stringify({
    ok: true,
    renamed: `${OLD_USERNAME} → ${NEW_USERNAME}`,
    user: verify[0],
    env_hint: [
      "SUPER_SYSTEM_DEVELOPER_USERNAMES=ANYAMA254",
      "PRIMARY_SUPER_SYSTEM_DEVELOPER_USERNAME=ANYAMA254",
      "SYSTEM_DEVELOPER_USERNAME=ANYAMA254"
    ]
  }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
