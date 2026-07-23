#!/usr/bin/env node
"use strict";
/**
 * Ensure WANYAMA COMPREHENSIVE SCHOOL (043/CS/001) exists in the current database,
 * then seed profile + Grade 7/8/9 learners.
 *
 * Use on localhost when the institution exists on www.theimis.com but not in your local DB.
 * Website and localhost use separate databases — this does NOT pull from the website.
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const { seedWanyamaProfileAndLearners } = require("../src/services/wanyamaLearnersSeed");

const INSTITUTION_NAME = "WANYAMA COMPREHENSIVE SCHOOL";
const INSTITUTION_CODE = "043/CS/001";

async function ensureWanyamaInstitution() {
  const existing = await query(
    `SELECT id, institution_name, institution_code FROM institutions
     WHERE institution_code = ? OR LOWER(institution_name) LIKE '%wanyama%'
     ORDER BY id ASC LIMIT 1`,
    [INSTITUTION_CODE]
  );
  if (existing.length) {
    return { created: false, institution: existing[0] };
  }
  const insert = await query(
    `INSERT INTO institutions
      (institution_name, institution_code, email, phone, county, sub_county, location, village, postal_address, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      INSTITUTION_NAME,
      INSTITUTION_CODE,
      "wanyamaprimary@gmail.com",
      "0720739573",
      "Homa Bay",
      "Suba",
      "Mbita",
      "Mbita",
      "P. O. BOX 243-40305; MBITA"
    ]
  );
  const id = Number(insert.insertId || 0);
  return {
    created: true,
    institution: { id, institution_name: INSTITUTION_NAME, institution_code: INSTITUTION_CODE }
  };
}

async function main() {
  const force = process.argv.includes("--force");
  const skipSeed = process.argv.includes("--register-only");
  const idArg = process.argv.find((a) => a.startsWith("--institution-id="));
  const explicitId = idArg ? Number(idArg.split("=")[1]) : 0;

  console.log("[IMIS] Ensuring Wanyama institution in this database…");
  let institutionId = explicitId;
  if (!institutionId) {
    const ensured = await ensureWanyamaInstitution();
    institutionId = Number(ensured.institution.id);
    console.log(
      ensured.created
        ? `[IMIS] Created institution id=${institutionId} (${INSTITUTION_CODE})`
        : `[IMIS] Found existing institution id=${institutionId} (${ensured.institution.institution_name})`
    );
  }

  if (skipSeed) {
    console.log(JSON.stringify({ institution_id: institutionId, seeded: false }, null, 2));
    process.exit(0);
  }

  console.log("[IMIS] Seeding profile + learners…");
  const result = await seedWanyamaProfileAndLearners({ force, institutionId });
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Failed:", err.message || err);
  process.exit(1);
});
