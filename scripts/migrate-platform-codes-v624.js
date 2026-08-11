#!/usr/bin/env node
"use strict";
/**
 * Local migration: platform codes 254/SSD/001 & 254/SD/001,
 * purge 952252 from school institutions, update Joel/Wanyama sub-county codes.
 *
 * Usage: node scripts/migrate-platform-codes-v624.js
 */
const { query } = require("../src/config/db");
const {
  PLATFORM_INSTITUTION_CODES,
  buildSubCountyAbbrev
} = require("../src/config/institutionCodeSchema");
const { PLATFORM_COMPANY_NAME } = require("../src/constants/platformBrand");

const SSD_USERNAME = "952252";
const PLATFORM_CODE_MIGRATIONS = [
  { oldCode: "001/SSD/001", newCode: PLATFORM_INSTITUTION_CODES.SSD, name: "Barrister Digital Solutions Limited" },
  { oldCode: "001/SD/002", newCode: PLATFORM_INSTITUTION_CODES.SD, name: "IMIS System Developer Platform" }
];
const SCHOOL_CODE_UPDATES = [
  {
    matchName: "JOEL OMINO",
    newCode: "042/KC/CS/001",
    subCounty: "Kisumu Central",
    oldCodes: ["042/CS/001", "042/KC/CS/001"]
  },
  {
    matchName: "WANYAMA",
    newCode: "043/MB/CS/001",
    subCounty: "Mbita",
    oldCodes: ["043/CS/001", "043/MB/CS/001"]
  }
];

async function ensurePlatformInstitution({ oldCode, newCode, name }) {
  const oldRows = await query(
    `SELECT id, institution_code, institution_name FROM institutions WHERE UPPER(institution_code) = ?`,
    [oldCode.toUpperCase()]
  );
  const newRows = await query(
    `SELECT id, institution_code, institution_name FROM institutions WHERE UPPER(institution_code) = ?`,
    [newCode.toUpperCase()]
  );
  if (newRows.length) {
    console.log(`Platform institution already at ${newCode} (id=${newRows[0].id})`);
    await query(
      `UPDATE institutions SET institution_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [name, newRows[0].id]
    );
    if (oldRows.length && Number(oldRows[0].id) !== Number(newRows[0].id)) {
      await query(`UPDATE users SET institution_id = ? WHERE institution_id = ?`, [
        newRows[0].id,
        oldRows[0].id
      ]);
      await query(`DELETE FROM institutions WHERE id = ?`, [oldRows[0].id]);
      console.log(`Merged old platform institution ${oldCode} into ${newCode}`);
    }
    return Number(newRows[0].id);
  }
  if (oldRows.length) {
    await query(
      `UPDATE institutions SET institution_code = ?, institution_name = ?, sub_county = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [newCode, name, newCode.includes("/SSD/") ? "SSD" : "SD", oldRows[0].id]
    );
    console.log(`Updated platform institution ${oldCode} -> ${newCode} (id=${oldRows[0].id})`);
    return Number(oldRows[0].id);
  }
  const insert = await query(
    `INSERT INTO institutions
      (institution_name, institution_code, email, phone, county, category, sub_county, location, village, postal_address, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      name,
      newCode,
      "support@theimis.com",
      "+254725757767",
      "Nairobi",
      "Platform",
      newCode.includes("/SSD/") ? "SSD" : "SD",
      "National",
      "National",
      "P.O Box 30040-00100"
    ]
  );
  console.log(`Created platform institution ${newCode} (id=${insert.insertId})`);
  return Number(insert.insertId);
}

async function renamePlatformInstitutionNames() {
  const legacyNames = [
    "THE IMIS ENTERPRISE LIMITED",
    "THE IMIS ENTERPRISE Ltd",
    "IMIS ENTERPRISE LIMITED",
    "Mwendegu Enterprise Limited"
  ];
  for (const legacy of legacyNames) {
    const result = await query(
      `UPDATE institutions
       SET institution_name = ?, updated_at = CURRENT_TIMESTAMP
       WHERE UPPER(TRIM(institution_name)) = UPPER(TRIM(?))
          OR UPPER(institution_code) = ?`,
      [PLATFORM_COMPANY_NAME, legacy, PLATFORM_INSTITUTION_CODES.SSD.toUpperCase()]
    );
    if (result.affectedRows) {
      console.log(`Renamed platform institution "${legacy}" -> "${PLATFORM_COMPANY_NAME}"`);
    }
  }
  await query(
    `UPDATE institutions
     SET institution_name = ?, updated_at = CURRENT_TIMESTAMP
     WHERE UPPER(institution_code) = ?`,
    [PLATFORM_COMPANY_NAME, PLATFORM_INSTITUTION_CODES.SSD.toUpperCase()]
  );
}

async function updateSchoolInstitutionCodes() {
  for (const item of SCHOOL_CODE_UPDATES) {
    const rows = await query(
      `SELECT id, institution_name, institution_code, sub_county
       FROM institutions
       WHERE UPPER(institution_name) LIKE ?
       ORDER BY id ASC`,
      [`%${item.matchName.toUpperCase()}%`]
    );
    for (const row of rows) {
      const abbrev = buildSubCountyAbbrev(item.subCounty);
      await query(
        `UPDATE institutions
         SET institution_code = ?, sub_county = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [item.newCode, item.subCounty, row.id]
      );
      console.log(
        `School code updated: ${row.institution_name} (${row.institution_code}) -> ${item.newCode} [${abbrev}]`
      );
    }
  }
}

async function purge952252FromSchools(ssdInstitutionId) {
  const rows = await query(
    `SELECT u.id, u.username, u.role, u.institution_id, i.institution_code, i.institution_name
     FROM users u
     LEFT JOIN institutions i ON i.id = u.institution_id
     WHERE UPPER(u.username) = ?
     ORDER BY u.id ASC`,
    [SSD_USERNAME.toUpperCase()]
  );
  if (!rows.length) {
    console.log(`No users named ${SSD_USERNAME} found.`);
    return null;
  }
  let keeperId = null;
  for (const row of rows) {
    const onSsdPlatform =
      Number(row.institution_id) === Number(ssdInstitutionId) ||
      String(row.institution_code || "").toUpperCase() === PLATFORM_INSTITUTION_CODES.SSD;
    if (onSsdPlatform && !keeperId) {
      keeperId = Number(row.id);
      await query(
        `UPDATE users
         SET institution_id = ?, role = 'SUPER_SYSTEM_DEVELOPER', updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [ssdInstitutionId, row.id]
      );
      console.log(`Kept SSD trademark user id=${row.id} on ${PLATFORM_INSTITUTION_CODES.SSD}`);
      continue;
    }
    if (!keeperId) {
      keeperId = Number(row.id);
      await query(
        `UPDATE users
         SET institution_id = ?, role = 'SUPER_SYSTEM_DEVELOPER', updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [ssdInstitutionId, row.id]
      );
      console.log(`Moved ${SSD_USERNAME} id=${row.id} to ${PLATFORM_INSTITUTION_CODES.SSD}`);
      continue;
    }
    await query(`DELETE FROM users WHERE id = ?`, [row.id]);
    console.log(
      `Deleted duplicate ${SSD_USERNAME} id=${row.id} from ${row.institution_name || "unknown"} (${row.institution_code || "-"})`
    );
  }
  if (!keeperId) {
    console.log(`No SSD-platform ${SSD_USERNAME} user found — create one via SSD registration if needed.`);
  }
  return keeperId;
}

async function main() {
  console.log("=== IMIS v624 platform & SSD trademark migration (local) ===");
  const ssdId = await ensurePlatformInstitution(PLATFORM_CODE_MIGRATIONS[0]);
  await ensurePlatformInstitution(PLATFORM_CODE_MIGRATIONS[1]);
  await renamePlatformInstitutionNames();
  await updateSchoolInstitutionCodes();
  await purge952252FromSchools(ssdId);
  console.log("Migration complete.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
