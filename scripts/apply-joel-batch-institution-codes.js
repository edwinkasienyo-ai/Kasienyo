#!/usr/bin/env node
"use strict";
/**
 * Apply institution letter codes (A,B,C…) and activate End Term 2 batch for Joel Omino.
 * Usage: node scripts/apply-joel-batch-institution-codes.js
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const { JOEL_OMINO_BATCHES, joelOminoInstitutionBatchCode } = require("../src/services/joelOminoBatchRegistry");
const { seedJoelOminoExamBatches } = require("../src/services/joelOminoBatchSeedService");

const INSTITUTION_ID = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

async function main() {
  await seedJoelOminoExamBatches({ institution_id: INSTITUTION_ID });

  for (const spec of Object.values(JOEL_OMINO_BATCHES)) {
    const coded = joelOminoInstitutionBatchCode(spec);
    const rows = await query(
      `SELECT id, batch_json FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
      [INSTITUTION_ID, spec.batch_number]
    );
    if (!rows.length) {
      console.log(`[skip] missing batch ${spec.batch_number}`);
      continue;
    }
    const row = rows[0];
    let bj = {};
    try { bj = typeof row.batch_json === "object" ? row.batch_json : JSON.parse(row.batch_json || "{}"); } catch (_) { /* */ }
    bj.institution_code = spec.institution_code || "042/CS/001";
    bj.institution_letter = spec.institution_letter || null;
    bj.institution_batch_code = coded;
    bj.compact_batch_number = spec.batch_number;
    const status = spec.mandatory ? "active" : (spec.status || "active");
    await query(
      `UPDATE exam_batch_numbers SET batch_json=?, exam_session=?, status=?, updated_at=NOW() WHERE id=?`,
      [JSON.stringify(bj), spec.exam_session || spec.exam_type, status, row.id]
    );
    console.log(`[ok] #${row.id} ${coded} (${spec.exam_session}) status=${status}`);
  }

  // Ensure End Term 2 (ET-SEL) is the primary active Term 2 batch for marks/moderation.
  const etSel = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number='26-27-02-ET-SEL-001' LIMIT 1`,
    [INSTITUTION_ID]
  );
  if (etSel[0]?.id) {
    await query(
      `UPDATE exam_batch_numbers SET status='active', updated_at=NOW() WHERE id=?`,
      [etSel[0].id]
    );
    console.log(`[primary] End Term 2 batch #${etSel[0].id} active`);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] apply-joel-batch-institution-codes failed:", err.message || err);
  process.exit(1);
});
