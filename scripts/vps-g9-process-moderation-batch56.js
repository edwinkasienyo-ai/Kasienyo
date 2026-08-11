#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const BATCH_NUMBER = "26-27-02-ET-SEL-001";

(async () => {
  const batch = (await query(
    "SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1",
    [JOEL, BATCH_NUMBER]
  ))[0];
  if (!batch) throw new Error(`Batch not found: ${BATCH_NUMBER}`);
  const batchId = Number(batch.id);
  console.log(`[IMIS] processModeration batch #${batchId}`);
  const mod = await wf.processModeration(query, JOEL, batchId, { incremental: false }, USER);
  console.log(`[IMIS] moderation learners: ${mod?.marks_json?.learners?.length || 0}`);
  console.log("[IMIS] generateMeritList...");
  await wf.generateMeritList(query, JOEL, batchId, USER);
  console.log("[IMIS] done");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
