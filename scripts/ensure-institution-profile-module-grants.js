#!/usr/bin/env node
"use strict";
/**
 * Grant Institution Profile, Letterhead, Templates, and Laws modules to institution leadership.
 * Usage: node scripts/ensure-institution-profile-module-grants.js [institutionId]
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const { query } = require("../src/config/db");
const { ensureInstitutionProfileModuleGrants } = require("../src/services/institutionProvisioningService");

(async () => {
  const institutionIdArg = Number(process.argv[2] || process.env.WANYAMA_INSTITUTION_ID || 0);
  let institutionIds = [];
  if (institutionIdArg > 0) {
    institutionIds = [institutionIdArg];
  } else {
    const rows = await query(`SELECT id FROM institutions ORDER BY id ASC`);
    institutionIds = rows.map((row) => Number(row.id)).filter((id) => id > 0);
  }
  const results = [];
  for (const institutionId of institutionIds) {
    // eslint-disable-next-line no-await-in-loop
    const grantResult = await ensureInstitutionProfileModuleGrants(query, { institutionId });
    results.push({ institution_id: institutionId, ...grantResult });
  }
  process.stdout.write(JSON.stringify({ institutions: results.length, results }, null, 2));
  process.exit(0);
})().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
