#!/usr/bin/env node
"use strict";
/**
 * Normalize all usernames and institution codes to uppercase for uniform IMIS login/registration.
 * Usage: node scripts/migrate-usernames-uppercase.js
 */
const { query } = require("../src/config/db");

async function migrateInstitutionCodes() {
  const rows = await query(
    `SELECT id, institution_code FROM institutions
     WHERE institution_code IS NOT NULL
       AND BINARY institution_code <> UPPER(institution_code)`
  );
  for (const row of rows) {
    const upper = String(row.institution_code || "").trim().toUpperCase();
    const clash = await query(
      `SELECT id FROM institutions WHERE UPPER(institution_code) = ? AND id <> ? LIMIT 1`,
      [upper, row.id]
    );
    if (clash.length) {
      console.warn(`Skip institution id=${row.id} code ${row.institution_code} — ${upper} already used by id=${clash[0].id}`);
      continue;
    }
    await query(`UPDATE institutions SET institution_code = ? WHERE id = ?`, [upper, row.id]);
    console.log(`Institution code: ${row.institution_code} -> ${upper}`);
  }
}

async function migrateUsernames() {
  const rows = await query(
    `SELECT id, institution_id, username, full_name, role
     FROM users
     WHERE username IS NOT NULL
       AND BINARY username <> UPPER(username)
     ORDER BY institution_id ASC, id ASC`
  );
  let updated = 0;
  let skipped = 0;
  for (const row of rows) {
    const upper = String(row.username || "").trim().toUpperCase();
    if (!upper) continue;
    const clash = await query(
      `SELECT id, username FROM users
       WHERE institution_id = ? AND UPPER(username) = ? AND id <> ?
       LIMIT 1`,
      [row.institution_id, upper, row.id]
    );
    if (clash.length) {
      console.warn(
        `Delete duplicate user id=${row.id} (${row.username}) — keeper id=${clash[0].id} (${clash[0].username}) at institution ${row.institution_id}`
      );
      await query(`DELETE FROM users WHERE id = ?`, [row.id]);
      skipped += 1;
      continue;
    }
    await query(`UPDATE users SET username = ? WHERE id = ?`, [upper, row.id]);
    console.log(`User id=${row.id}: ${row.username} -> ${upper} (${row.role || "role?"})`);
    updated += 1;
  }
  console.log(`Usernames updated: ${updated}, duplicates removed: ${skipped}`);
}

async function main() {
  console.log("=== IMIS username / institution code uppercase migration ===");
  await migrateInstitutionCodes();
  await migrateUsernames();
  console.log("Migration complete.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
