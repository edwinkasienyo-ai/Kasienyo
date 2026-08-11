#!/usr/bin/env node
"use strict";
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

(async () => {
  const suspended = await query(
    "SELECT id,username,full_name,role,institution_id FROM users WHERE marks_entry_suspended=1"
  );
  const marks = await wf.listMarksForEntry(query, 3, 56, { limit: 5 });
  const items = marks?.items || marks || [];
  console.log(JSON.stringify({
    suspended_users: suspended,
    marks_entry_sample_count: items.length
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error("FAIL", e.message || e);
  process.exit(1);
});
