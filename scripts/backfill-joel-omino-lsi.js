#!/usr/bin/env node
"use strict";

require("dotenv").config();
const { query } = require("../src/config/db");
const { backfillInstitutionLearnerLsi } = require("../src/services/learnerLsiService");

const INSTITUTION_CODE = "042/CS/001";

async function main() {
  const [inst] = await query(`SELECT id FROM institutions WHERE institution_code = ? LIMIT 1`, [INSTITUTION_CODE]);
  const institutionId = Number(inst?.id || 0);
  if (!institutionId) throw new Error(`Institution not found: ${INSTITUTION_CODE}`);

  const result = await backfillInstitutionLearnerLsi(institutionId);
  const [missing] = await query(
    `SELECT COUNT(*) AS c FROM learners WHERE institution_id = ? AND (learner_system_id IS NULL OR learner_system_id = '')`,
    [institutionId]
  );
  const dupes = await query(
    `SELECT learner_system_id, COUNT(*) AS c
     FROM learners
     WHERE institution_id = ? AND learner_system_id IS NOT NULL AND learner_system_id <> ''
     GROUP BY learner_system_id
     HAVING COUNT(*) > 1`,
    [institutionId]
  );

  console.log(
    JSON.stringify(
      {
        institution_id: institutionId,
        institution_code: INSTITUTION_CODE,
        ...result,
        missing_lsi: Number(missing?.c || 0),
        duplicate_lsi_groups: Array.isArray(dupes) ? dupes.length : 0
      },
      null,
      2
    )
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
