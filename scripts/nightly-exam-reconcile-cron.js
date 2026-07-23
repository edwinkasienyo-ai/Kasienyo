#!/usr/bin/env node
"use strict";
/**
 * Tier 3.3 — nightly reconciliation across institutions (cron/PM2).
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const wfSvc = require("../src/services/examWorkflowPipelineService");

async function reconcileInstitution(institutionId) {
  const batches = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? ORDER BY id DESC LIMIT 20`,
    [institutionId]
  ).catch(() => []);
  const mismatches = [];
  for (const row of batches) {
    const batchId = Number(row.id);
    const modRows = await query(
      `SELECT id, marks_json FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
      [institutionId, batchId]
    ).catch(() => []);
    const marksCount = (await query(
      `SELECT COUNT(*) AS c FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
      [institutionId, batchId]
    ).catch(() => [{ c: 0 }]))[0]?.c;
    const modLearners = modRows[0]?.marks_json?.learners?.length || 0;
    if (marksCount > 0 && modLearners === 0) {
      mismatches.push({ batchId, issue: "marks_without_moderation", marksCount });
      await wfSvc.processModeration(query, institutionId, batchId, { incremental: true }, null).catch(() => null);
    } else if (marksCount > 0 && modLearners > 0) {
      await wfSvc.generateMeritList(query, institutionId, batchId, null).catch(() => null);
    }
  }
  return { institutionId, mismatches: mismatches.length, details: mismatches.slice(0, 10) };
}

async function main() {
  const institutions = await query(
    `SELECT id FROM institutions WHERE COALESCE(is_active,1)=1 ORDER BY id LIMIT 200`
  ).catch(() => []);
  const results = [];
  for (const inst of institutions) {
    results.push(await reconcileInstitution(Number(inst.id)));
  }
  const totalMismatch = results.reduce((a, r) => a + r.mismatches, 0);
  console.log(JSON.stringify({ timestamp: new Date().toISOString(), totalMismatch, results: results.slice(0, 20) }, null, 2));
  if (totalMismatch > 0 && process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    try {
      const fetch = require("node-fetch");
      await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: process.env.TELEGRAM_CHAT_ID,
          text: `[IMIS] Nightly exam reconcile: ${totalMismatch} mismatch(es) auto-repaired or flagged.`
        })
      });
    } catch (_) { /* optional alert channel */ }
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
