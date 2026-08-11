#!/usr/bin/env node
"use strict";

/**
 * Joel Omino — keep exactly one active exam batch; deactivate all others.
 * Prefers Mid Term ET-ALL, then newest ET-ALL, then newest active batch.
 *
 * Usage:
 *   node scripts/joel-enforce-single-active-batch.js
 *   node scripts/joel-enforce-single-active-batch.js --dry-run
 *   node scripts/joel-enforce-single-active-batch.js --keep 26-27-02-MT-ALL-001
 */

require("dotenv").config();
const { query } = require("../src/config/db");

const DRY_RUN = process.argv.includes("--dry-run");
const INSTITUTION_ID = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

function pickPrimaryBatch(rows) {
  const keepNum = String(arg("--keep", "")).trim();
  if (keepNum) {
    const hit = rows.find((r) => String(r.batch_number || "") === keepNum);
    if (hit) return hit;
  }
  const mt = rows.find((r) => /ET-SEL/i.test(String(r.batch_number || "")));
  if (mt) return mt;
  const et = rows.filter((r) => /-02-ET-/i.test(String(r.batch_number || "")))
    .sort((a, b) => Number(b.id) - Number(a.id));
  if (et.length) return et[0];
  return rows.slice().sort((a, b) => Number(b.id) - Number(a.id))[0];
}

async function main() {
  const active = await query(
    `SELECT id, batch_number, status, updated_at FROM exam_batch_numbers
     WHERE institution_id=? AND status='active' ORDER BY id DESC`,
    [INSTITUTION_ID]
  ).catch(() => []);

  if (!active.length) {
    console.log(JSON.stringify({ institution_id: INSTITUTION_ID, message: "No active batches found." }, null, 2));
    process.exit(0);
  }

  const primary = pickPrimaryBatch(active);
  const deactivate = active.filter((b) => Number(b.id) !== Number(primary.id));

  if (!deactivate.length) {
    console.log(JSON.stringify({
      institution_id: INSTITUTION_ID,
      primary: primary.batch_number,
      primary_id: primary.id,
      message: "Already single active batch."
    }, null, 2));
    process.exit(0);
  }

  if (!DRY_RUN) {
    for (const row of deactivate) {
      await query(
        `UPDATE exam_batch_numbers SET status='inactive', updated_at=NOW() WHERE id=? AND institution_id=?`,
        [row.id, INSTITUTION_ID]
      );
    }
  }

  console.log(JSON.stringify({
    institution_id: INSTITUTION_ID,
    dry_run: DRY_RUN,
    primary: primary.batch_number,
    primary_id: primary.id,
    deactivated: deactivate.map((b) => ({ id: b.id, batch_number: b.batch_number }))
  }, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] joel-enforce-single-active-batch failed:", err.message || err);
  process.exit(1);
});
