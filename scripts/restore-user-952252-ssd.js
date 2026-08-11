#!/usr/bin/env node
"use strict";
/**
 * Bind username 952252 exclusively to SSD platform institution 254/SSD/001.
 * Removes duplicate 952252 rows from school institutions (password unchanged on keeper).
 *
 * Usage: node scripts/restore-user-952252-ssd.js
 */
const { query } = require("../src/config/db");
const { PLATFORM_INSTITUTION_CODES } = require("../src/config/institutionCodeSchema");

const SSD_USERNAME = "952252";

async function ensureSsdInstitutionId() {
  const existing = await query(
    `SELECT id FROM institutions WHERE UPPER(institution_code) = ? LIMIT 1`,
    [PLATFORM_INSTITUTION_CODES.SSD.toUpperCase()]
  );
  if (existing.length) return Number(existing[0].id);
  const insert = await query(
    `INSERT INTO institutions
      (institution_name, institution_code, email, phone, county, category, sub_county, location, village, postal_address, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      "Barrister Digital Solutions Limited",
      PLATFORM_INSTITUTION_CODES.SSD,
      "support@theimis.com",
      "+254725757767",
      "Nairobi",
      "Platform",
      "SSD",
      "National",
      "National",
      "P.O Box 30040-00100"
    ]
  );
  return Number(insert.insertId);
}

async function main() {
  const ssdInstitutionId = await ensureSsdInstitutionId();
  const rows = await query(
    `SELECT u.id, u.username, u.role, u.institution_id, i.institution_code, i.institution_name
     FROM users u
     LEFT JOIN institutions i ON i.id = u.institution_id
     WHERE UPPER(u.username) = ?
     ORDER BY u.id ASC`,
    [SSD_USERNAME.toUpperCase()]
  );
  if (!rows.length) {
    console.error(`User ${SSD_USERNAME} not found. Register via SSD/SD Registration first.`);
    process.exit(1);
  }
  console.log("Before:", rows);
  let keeper = null;
  for (const row of rows) {
    const onSsd =
      Number(row.institution_id) === Number(ssdInstitutionId) ||
      String(row.institution_code || "").toUpperCase() === PLATFORM_INSTITUTION_CODES.SSD;
    if (onSsd && !keeper) {
      keeper = row;
      await query(
        `UPDATE users SET institution_id = ?, role = 'SUPER_SYSTEM_DEVELOPER', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [ssdInstitutionId, row.id]
      );
      continue;
    }
    await query(`DELETE FROM users WHERE id = ?`, [row.id]);
  }
  const after = await query(
    `SELECT u.id, u.username, u.role, u.institution_id, i.institution_code
     FROM users u
     LEFT JOIN institutions i ON i.id = u.institution_id
     WHERE UPPER(u.username) = ?`,
    [SSD_USERNAME.toUpperCase()]
  );
  console.log("After:", after);
  console.log(`${SSD_USERNAME} bound exclusively to ${PLATFORM_INSTITUTION_CODES.SSD} (password not changed).`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
