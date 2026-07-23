#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

(async () => {
  const byId = await wf.listTimetables(query, 3, 56, {});
  const byNum = await wf.listTimetables(query, 3, null, { batch_number: "26-27-02-ET-SEL-001" });
  console.log(JSON.stringify({
    by_batch_id: { count: byId.length, id: byId[0]?.id, slots: byId[0]?.schedule_json?.slots?.length || 0 },
    by_batch_number: { count: byNum.length, id: byNum[0]?.id, slots: byNum[0]?.schedule_json?.slots?.length || 0 }
  }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
