#!/usr/bin/env node
"use strict";
/** Recreate SSD trademark user 952252 on 254/SSD/001 if missing after migration. */
const { query } = require("../src/config/db");
const { hashPassword } = require("../src/utils/password");
const { PLATFORM_INSTITUTION_CODES } = require("../src/config/institutionCodeSchema");

async function main() {
  const username = process.env.SUPER_SYSTEM_DEVELOPER_USERNAME || "952252";
  const password = process.env.SUPER_SYSTEM_DEVELOPER_PASSWORD || "Sheeza@2015";
  const fullName = process.env.SUPER_SYSTEM_DEVELOPER_FULL_NAME || "Edwin Onyango";
  const instRows = await query(
    `SELECT id FROM institutions WHERE UPPER(institution_code) = ? LIMIT 1`,
    [PLATFORM_INSTITUTION_CODES.SSD.toUpperCase()]
  );
  if (!instRows.length) {
    console.error(`SSD platform institution ${PLATFORM_INSTITUTION_CODES.SSD} not found. Run migrate script first.`);
    process.exit(1);
  }
  const institutionId = Number(instRows[0].id);
  const existing = await query(`SELECT id FROM users WHERE UPPER(username) = ? LIMIT 1`, [username.toUpperCase()]);
  if (existing.length) {
    await query(
      `UPDATE users SET institution_id = ?, role = 'SUPER_SYSTEM_DEVELOPER', is_active = 1 WHERE id = ?`,
      [institutionId, existing[0].id]
    );
    console.log(`Synced existing ${username} to ${PLATFORM_INSTITUTION_CODES.SSD}`);
    process.exit(0);
  }
  const passwordHash = await hashPassword(password);
  await query(
    `INSERT INTO users
      (institution_id, full_name, username, password_hash, password_last_changed_at, password_expires_at, must_change_password, role, email, phone, is_active)
     VALUES (?, ?, ?, ?, NOW(), NULL, 0, 'SUPER_SYSTEM_DEVELOPER', ?, ?, 1)`,
    [
      institutionId,
      fullName,
      username,
      passwordHash,
      process.env.SYSTEM_DEVELOPER_EMAIL || "support@theimis.com",
      process.env.SYSTEM_DEVELOPER_PHONE || "+254725757767"
    ]
  );
  console.log(`Created ${username} on ${PLATFORM_INSTITUTION_CODES.SSD}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
