#!/usr/bin/env node
"use strict";

/**
 * Assign Learners School Identity (LPI/001…) for Joel Omino — Grade 9 → Grade 1, then name.
 * Usage: node scripts/backfill-joel-omino-lpi.js
 */

require("dotenv").config();
const { query } = require("../src/config/db");
const {
  backfillInstitutionSchoolIdentitySequence,
  backfillInstitutionLearnerLsi
} = require("../src/services/learnerLsiService");

const JOEL_OMINO_CODE = "042/CS/001";

async function main() {
  const force = process.argv.includes("--force");
  const rows = await query(
    `SELECT id, institution_name, institution_code
     FROM institutions
     WHERE UPPER(institution_code) = ?
     LIMIT 1`,
    [JOEL_OMINO_CODE.toUpperCase()]
  );
  if (!rows.length) {
    console.error(`Institution ${JOEL_OMINO_CODE} not found.`);
    process.exit(1);
  }
  const institutionId = Number(rows[0].id);
  console.log(`Backfilling LPI for ${rows[0].institution_name} (${rows[0].institution_code}) id=${institutionId}`);

  const identity = await backfillInstitutionSchoolIdentitySequence(institutionId, {
    gradeHighToLow: true,
    forceReassign: force
  });
  const lsi = await backfillInstitutionLearnerLsi(institutionId);
  const [stats] = await query(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN learner_serial_number IS NULL THEN 1 ELSE 0 END) AS missing_serial
     FROM learners WHERE institution_id = ?`,
    [institutionId]
  );
  console.log(JSON.stringify({ identity, lsi, stats }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
