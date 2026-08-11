#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { hashPassword } = require("../src/utils/password");

(async () => {
  const inst = await query(
    "SELECT id FROM institutions WHERE institution_code='043/CS/001' LIMIT 1"
  );
  const institutionId = Number(inst[0]?.id || 0);
  if (!institutionId) throw new Error("Wanyama institution not found");

  const pwd = await hashPassword("Wanyama@2026");
  const byName = await query(
    `SELECT id, username FROM users
     WHERE institution_id=? AND UPPER(full_name)='EDWIN ONYANGO' AND role='HEAD_OF_INSTITUTION'
     ORDER BY id ASC LIMIT 1`,
    [institutionId]
  );
  const hoi = byName[0];
  if (!hoi) throw new Error("HOI account not found");

  const clash = await query(
    "SELECT id, username FROM users WHERE LOWER(username)='edwinonyango' AND id<>? LIMIT 1",
    [hoi.id]
  );
  if (clash.length) {
    await query(
      "UPDATE users SET username=CONCAT(username, '_legacy'), is_active=0 WHERE id=?",
      [clash[0].id]
    );
  }

  await query(
    `UPDATE users SET username='edwinonyango', institution_id=?, role='HEAD_OF_INSTITUTION', is_active=1,
     email=COALESCE(NULLIF(email,''), 'edwinonyango@wanyama.ac.ke'),
     password_hash=?, must_change_password=0, failed_login_attempts=0, locked_until=NULL
     WHERE id=?`,
    [institutionId, pwd, hoi.id]
  );

  const rows = await query(
    "SELECT id, username, full_name, role, email, is_active FROM users WHERE id=?",
    [hoi.id]
  );
  process.stdout.write(JSON.stringify(rows[0], null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
