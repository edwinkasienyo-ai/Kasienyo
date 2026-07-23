#!/usr/bin/env node
"use strict";
/**
 * Tier 1.10 — on marks entry window close, flag remaining empty cells as Incomplete (I).
 */
require("dotenv").config();
const wfSvc = require("../src/services/examWorkflowPipelineService");
const { query } = require("../src/config/db");

async function applyIncompleteForBatch(institutionId, batchId, userId = null) {
  const learners = await wfSvc.listMarksForEntry(query, institutionId, batchId, {});
  let updated = 0;
  for (const row of learners || []) {
    const marks = row.marks ?? row.mark;
    const code = String(row.special_code || "").trim().toUpperCase();
    if (code === "X" || code === "Y" || code === "I") continue;
    if (marks != null && marks !== "") continue;
    const la = row.learning_area;
    if (!la) continue;
    await query(
      `INSERT INTO exam_marks_records
       (institution_id, batch_id, learner_id, learning_area, marks, special_code, entered_by, status, metadata_json)
       VALUES (?,?,?,?,NULL,'I',?, 'incomplete', ?)
       ON DUPLICATE KEY UPDATE special_code='I', marks=NULL, status='incomplete', updated_at=NOW()`,
      [institutionId, batchId, row.learner_id, la, userId, JSON.stringify({ auto_incomplete_on_window_close: true })]
    ).catch(() => null);
    updated += 1;
  }
  return { batch_id: batchId, updated };
}

async function main() {
  const institutionId = Number(process.argv[2] || process.env.JOEL_OMINO_INSTITUTION_ID || 0);
  const batchId = Number(process.argv[3] || 0);
  if (!institutionId || !batchId) {
    console.error("Usage: node scripts/apply-incomplete-on-window-close.js [institution_id] [batch_id]");
    process.exit(1);
  }
  const result = await applyIncompleteForBatch(institutionId, batchId);
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { applyIncompleteForBatch };
