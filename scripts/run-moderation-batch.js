#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

const batchId = Number(process.argv[2] || 56);
const inst = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const userId = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

(async () => {
  console.log(`Processing moderation batch ${batchId} (inst ${inst})…`);
  const mod = await wf.processModeration(query, inst, batchId, {}, userId);
  console.log("moderation:", mod?.total_marks != null ? `${mod.total_marks} marks` : "done");
  if (typeof wf.regenerateMeritFromModeration === "function") {
    const merit = await wf.regenerateMeritFromModeration(query, inst, batchId, userId);
    console.log("merit (regenerate):", merit?.entries?.length != null ? `${merit.entries.length} entries` : "ok");
  } else {
    const merit = await wf.generateMeritList(query, inst, batchId, userId);
    console.log("merit list:", merit?.entries?.length != null ? `${merit.entries.length} entries` : "generated");
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
