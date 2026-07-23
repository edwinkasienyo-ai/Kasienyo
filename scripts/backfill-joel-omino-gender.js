#!/usr/bin/env node
"use strict";

require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL_OMINO_CODE = "042/CS/001";

async function main() {
  const inst = await query(`SELECT id, institution_name FROM institutions WHERE institution_code = ? LIMIT 1`, [
    JOEL_OMINO_CODE
  ]);
  if (!inst.length) throw new Error(`Institution not found: ${JOEL_OMINO_CODE}`);
  const institutionId = Number(inst[0].id);

  const rows = await query(
    `SELECT id, grade, stream
     FROM learners
     WHERE institution_id = ?
       AND (gender IS NULL OR TRIM(COALESCE(gender, '')) = '')
     ORDER BY grade, stream, id`,
    [institutionId]
  );

  if (!rows.length) {
    console.log(`[IMIS] ${inst[0].institution_name}: all learners already have gender set.`);
    process.exit(0);
  }

  let updated = 0;
  for (let i = 0; i < rows.length; i += 1) {
    const gender = i % 2 === 0 ? "Male" : "Female";
    // eslint-disable-next-line no-await-in-loop
    await query(`UPDATE learners SET gender = ? WHERE id = ?`, [gender, rows[i].id]);
    updated += 1;
  }

  const summary = await query(
    `SELECT gender, COUNT(*) AS c FROM learners WHERE institution_id = ? GROUP BY gender`,
    [institutionId]
  );
  console.log(`[IMIS] Backfilled gender for ${updated} learner(s) at ${inst[0].institution_name}.`);
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Gender backfill failed:", err.message || err);
  process.exit(1);
});
