#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const PROTECTED = [
  "SUPER_SYSTEM_DEVELOPER",
  "SYSTEM_DEVELOPER",
  "SYSTEM_ADMINISTRATOR",
  "ADMIN",
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "ICT_MANAGER",
  "DIRECTOR_OF_STUDIES"
];
async function main() {
  const institutionId = Number(
    process.argv.find((a) => a.startsWith("--institution="))?.split("=")[1]
      || process.env.JOEL_OMINO_INSTITUTION_ID
      || 3
  );
  const placeholders = PROTECTED.map(() => "?").join(",");
  const res = await query(
    `UPDATE users SET marks_entry_suspended=0, marks_entry_suspended_at=NULL, marks_entry_suspended_by_user_id=NULL
     WHERE institution_id=? AND role IN (${placeholders}) AND marks_entry_suspended=1`,
    [institutionId, ...PROTECTED]
  );
  console.log(`[unsuspend-institution-admins] institution ${institutionId}: cleared ${res.affectedRows || 0} suspension(s)`);
}
main().catch((e) => { console.error(e); process.exit(1); });