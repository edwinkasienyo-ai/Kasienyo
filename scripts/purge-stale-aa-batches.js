#!/usr/bin/env node
"use strict";
/**
 * Purge stale Assessment & Academic batches for Joel (3) and Wanyama (4).
 * Keeps institution-coded canonical batches only; sets all to inactive.
 * Usage: node scripts/purge-stale-aa-batches.js [--apply]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { isInstitutionCodedBatch } = require("../src/services/assessmentAcademic/canonicalBatchFilter");

const APPLY = process.argv.includes("--apply");
const JOEL = 3;
const WANYAMA = 4;

const JOEL_KEEP = new Map([
  [57, "042-CS-001-26-27-01-A-ET-ALL"],
  [32, "042-CS-001-26-27-02-B-HS-G9"],
  [84, "042-CS-001-26-27-02-A-MT-ALL"],
  [56, "042-CS-001-26-27-02-C-ET-SEL"]
]);

const WANYAMA_KEEP = new Map([[58, "043-CS-001-26-27-02-A-ET-G789"]]);

async function deleteBatchCascade(batchId, institutionId) {
  const tables = [
    "exam_marks_records",
    "exam_candidate_registrations",
    "exam_moderation_batches",
    "exam_merit_lists",
    "exam_batch_scope"
  ];
  for (const table of tables) {
    try {
      if (APPLY) await query(`DELETE FROM ${table} WHERE institution_id=? AND batch_id=?`, [institutionId, batchId]);
    } catch (e) {
      if (!/Unknown column|doesn't exist/i.test(String(e.message))) throw e;
    }
  }
  if (APPLY) await query(`DELETE FROM exam_batch_numbers WHERE id=? AND institution_id=?`, [batchId, institutionId]);
}

async function cleanupInstitution(institutionId, keepMap) {
  const keepIds = new Set([...keepMap.keys()]);
  const rows = await query(
    `SELECT id, batch_number, status FROM exam_batch_numbers WHERE institution_id=? ORDER BY id`,
    [institutionId]
  );
  const report = { kept: [], deleted: [], renumbered: [] };

  for (const row of rows) {
    if (keepIds.has(Number(row.id))) {
      const targetNumber = keepMap.get(Number(row.id));
      if (targetNumber && row.batch_number !== targetNumber) {
        console.log(`  renumber ${row.id}: ${row.batch_number} -> ${targetNumber}`);
        if (APPLY) {
          await query(`UPDATE exam_batch_numbers SET batch_number=? WHERE id=? AND institution_id=?`, [
            targetNumber,
            row.id,
            institutionId
          ]);
        }
        report.renumbered.push({ id: row.id, from: row.batch_number, to: targetNumber });
      }
      if (APPLY) {
        await query(`UPDATE exam_batch_numbers SET status='inactive' WHERE id=? AND institution_id=?`, [
          row.id,
          institutionId
        ]);
      }
      report.kept.push({ id: row.id, batch_number: targetNumber || row.batch_number, status: "inactive" });
      continue;
    }

    const stale =
      !isInstitutionCodedBatch(row.batch_number) ||
      /^26-27-\d{2}-/i.test(String(row.batch_number || "")) && !String(row.batch_number).includes("/CS/");

    if (stale || !keepIds.has(Number(row.id))) {
      console.log(`  delete stale batch ${row.id} (${row.batch_number}) status=${row.status}`);
      await deleteBatchCascade(row.id, institutionId);
      report.deleted.push({ id: row.id, batch_number: row.batch_number });
    }
  }

  return report;
}

(async () => {
  console.log(`[purge-stale-aa-batches] ${APPLY ? "APPLY" : "DRY-RUN"}\n`);

  const joelReport = await cleanupInstitution(JOEL, JOEL_KEEP);
  console.log("\n--- Wanyama ---");
  const wanyamaReport = await cleanupInstitution(WANYAMA, WANYAMA_KEEP);

  const verify = {
    joel: await query(`SELECT id, batch_number, status FROM exam_batch_numbers WHERE institution_id=? ORDER BY id`, [
      JOEL
    ]),
    wanyama: await query(`SELECT id, batch_number, status FROM exam_batch_numbers WHERE institution_id=? ORDER BY id`, [
      WANYAMA
    ])
  };

  const out = {
    at: new Date().toISOString(),
    apply: APPLY,
    joel: joelReport,
    wanyama: wanyamaReport,
    verify
  };

  const outPath = path.join(__dirname, "data", "purge-stale-aa-batches-report.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log("\n--- Verify ---");
  console.log(JSON.stringify(verify, null, 2));
  console.log(`\nReport: ${outPath}`);
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
