#!/usr/bin/env node
"use strict";

/**
 * Migrate all exam_batch_numbers to institution-coded serial format:
 *   042-CS-001-A-26-27-02-ET
 *
 * Usage:
 *   node scripts/migrate-batch-serial-numbers.js
 *   node scripts/migrate-batch-serial-numbers.js --institution=83
 *   node scripts/migrate-batch-serial-numbers.js --dry-run
 */

const { query } = require("../src/config/db");
const batchFmt = require("../src/utils/batchNumberFormat");

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const instArg = args.find((a) => a.startsWith("--institution="));
  const institutionId = instArg ? Number(instArg.split("=")[1]) : 0;

  let institutionIds = [];
  if (institutionId) {
    institutionIds = [institutionId];
  } else {
    const rows = await query(
      `SELECT DISTINCT institution_id AS id FROM exam_batch_numbers ORDER BY institution_id ASC`
    ).catch(() => []);
    institutionIds = rows.map((r) => Number(r.id)).filter(Boolean);
  }

  console.log(`Migrating batch serial numbers for ${institutionIds.length} institution(s)${dryRun ? " (dry run)" : ""}…`);

  let totalUpdated = 0;
  for (const id of institutionIds) {
    const result = await batchFmt.migrateInstitutionBatchNumbers(query, id, { dryRun });
    totalUpdated += result.updated;
    console.log(`Institution ${id}: ${result.updated} batch(es)`);
    for (const b of result.batches || []) {
      console.log(`  ${b.old_number} → ${b.batch_number} [${b.letter}]`);
    }
  }

  console.log(`Done. ${totalUpdated} batch number(s) ${dryRun ? "would be" : ""} updated.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
