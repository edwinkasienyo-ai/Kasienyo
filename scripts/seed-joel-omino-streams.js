#!/usr/bin/env node
"use strict";

require("dotenv").config();
const { query } = require("../src/config/db");

const INSTITUTION_CODE = "042/CS/001";

async function main() {
  const [inst] = await query(`SELECT id FROM institutions WHERE institution_code = ? LIMIT 1`, [INSTITUTION_CODE]);
  const institutionId = Number(inst?.id || 0);
  if (!institutionId) throw new Error(`Institution not found: ${INSTITUTION_CODE}`);

  const pairs = await query(
    `SELECT DISTINCT TRIM(grade) AS grade_or_form, TRIM(stream) AS stream_name
     FROM learners
     WHERE institution_id = ?
       AND TRIM(COALESCE(stream, '')) <> ''
       AND TRIM(COALESCE(grade, '')) <> ''
     UNION
     SELECT DISTINCT TRIM(form_name) AS grade_or_form, TRIM(stream) AS stream_name
     FROM learners
     WHERE institution_id = ?
       AND TRIM(COALESCE(stream, '')) <> ''
       AND TRIM(COALESCE(form_name, '')) <> ''`,
    [institutionId, institutionId]
  );

  let created = 0;
  let skipped = 0;
  for (const row of pairs) {
    const grade = String(row.grade_or_form || "").trim() || null;
    const streamName = String(row.stream_name || "").trim();
    if (!streamName) {
      skipped += 1;
      continue;
    }
    try {
      // eslint-disable-next-line no-await-in-loop
      await query(
        `INSERT INTO institution_streams (institution_id, grade_or_form, stream_name, created_by_user_id)
         VALUES (?, ?, ?, 'seed-joel-omino-streams')`,
        [institutionId, grade, streamName]
      );
      created += 1;
    } catch (error) {
      if (error?.code === "ER_DUP_ENTRY") skipped += 1;
      else throw error;
    }
  }

  console.log(
    JSON.stringify(
      {
        institution_id: institutionId,
        institution_code: INSTITUTION_CODE,
        pairs_found: pairs.length,
        created,
        skipped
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
