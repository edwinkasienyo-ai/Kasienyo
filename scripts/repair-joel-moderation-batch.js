#!/usr/bin/env node
"use strict";
/** Rebuild moderation + merit for Joel Omino End Term 2 batch (institution 3). */
require("dotenv").config();
const { query } = require("../src/config/db");
const wfSvc = require("../src/services/examWorkflowPipelineService");

const INSTITUTION_ID = Number(process.env.INST || process.env.INSTITUTION_ID || 3);
const BATCH_NUMBER = process.env.BATCH || "26-27-02-ET-SEL-001";

async function main() {
  const rows = await query(
    "SELECT id, batch_number, status FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1",
    [INSTITUTION_ID, BATCH_NUMBER]
  );
  const batch = rows?.[0];
  if (!batch) {
    console.error("Batch not found:", BATCH_NUMBER);
    process.exit(1);
  }
  const batchId = Number(batch.id);
  console.log("Batch:", batch.batch_number, "#" + batchId, batch.status);

  const markCount = await query(
    "SELECT COUNT(*) AS c, COUNT(DISTINCT learner_id) AS learners FROM exam_marks_records WHERE institution_id=? AND batch_id=?",
    [INSTITUTION_ID, batchId]
  );
  console.log("Marks in DB:", markCount[0]);

  const result = await wfSvc.processModeration(query, INSTITUTION_ID, batchId, {}, null);
  console.log("Moderation processed:", result?.learner_count || result?.saved || JSON.stringify(result).slice(0, 200));

  try {
    const merit = await wfSvc.generateMeritList(query, INSTITUTION_ID, batchId, null);
    console.log("Merit entries:", merit?.list_json?.entries?.length || merit?.entries?.length || 0);
  } catch (e) {
    console.warn("Merit generate:", e.message);
  }

  const mod = await query(
    "SELECT id, batch_id, status, JSON_LENGTH(marks_json, '$.learners') AS learners FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1",
    [INSTITUTION_ID, batchId]
  );
  console.log("Moderation row:", mod[0] || "none");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
