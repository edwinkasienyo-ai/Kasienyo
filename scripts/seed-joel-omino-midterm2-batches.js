#!/usr/bin/env node
"use strict";

require("dotenv").config();
const { query } = require("../src/config/db");
const { registerLegacyBatchSet } = require("../src/services/legacyExamBatchService");

const JOEL_OMINO_CODE = "042/CS/001";

async function main() {
  const rows = await query(`SELECT id, institution_name FROM institutions WHERE institution_code = ? LIMIT 1`, [
    JOEL_OMINO_CODE
  ]);
  if (!rows.length) throw new Error(`Institution not found: ${JOEL_OMINO_CODE}`);
  const institutionId = Number(rows[0].id);
  console.log(`[IMIS] Registering Term 2 Mid Term legacy batches for ${rows[0].institution_name} (id=${institutionId})…`);
  const result = await registerLegacyBatchSet(
    institutionId,
    {
      academic_year: "2026/2027",
      term: "Term 2",
      exam_session: "Mid Term",
      source: "joel_omino_midterm2_seed"
    },
    1
  );
  console.log(JSON.stringify(result, null, 2));
  console.log(`[IMIS] Done — created ${result.created}, skipped ${result.skipped}.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Seed failed:", err.message || err);
  process.exit(1);
});
