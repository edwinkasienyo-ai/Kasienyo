#!/usr/bin/env node
"use strict";
/**
 * Lightweight moderation check — avoids loading/sorting huge marks_json blobs.
 * Usage: node scripts/verify-moderation-batch.js --batch 26-27-02-MT-ALL-001
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const { gradesEquivalent } = require("../src/utils/gradeLabels");

const INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const batchNo = (() => {
  const i = process.argv.indexOf("--batch");
  return i >= 0 ? process.argv[i + 1] : "26-27-02-MT-ALL-001";
})();

async function main() {
  const [batch] = await query(
    "SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1",
    [INST, batchNo]
  );
  if (!batch?.id) {
    console.error("[verify] Batch not found:", batchNo);
    process.exit(1);
  }

  const meta = await query(
    `SELECT id, grade, status, processed_at,
            JSON_LENGTH(marks_json, '$.learners') AS learner_count
     FROM exam_moderation_batches
     WHERE institution_id=? AND batch_id=?
     ORDER BY id DESC`,
    [INST, batch.id]
  ).catch(async () => {
    const rows = await query(
      "SELECT id, grade, status, processed_at FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC",
      [INST, batch.id]
    );
    return rows.map((r) => ({ ...r, learner_count: null }));
  });

  console.log("[verify] Batch:", batchNo, "id:", batch.id);
  console.log("[verify] Moderation rows:", meta.length);
  meta.forEach((r) => {
    console.log(`  #${r.id} grade=${r.grade || "All"} learners=${r.learner_count ?? "?"} status=${r.status} at=${r.processed_at || "—"}`);
  });

  const modRows = await wf.listModeration(query, INST, batch.id, { skipCache: true });
  const mod = modRows[0];
  let json = mod?.marks_json;
  if (typeof json === "string") {
    try { json = JSON.parse(json); } catch { json = null; }
  }
  const learners = json?.learners || [];
  const g6 = learners.filter((l) => gradesEquivalent(l.grade, "Grade 6")).length;
  console.log("[verify] Active moderation learners:", learners.length);
  console.log("[verify] Grade 6 learners:", g6);
  process.exit(learners.length > 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("[verify]", e?.message || e);
  process.exit(1);
});
