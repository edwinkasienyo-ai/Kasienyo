#!/usr/bin/env node
"use strict";
require("dotenv").config();
const wf = require("../src/services/examWorkflowPipelineService");
const { query } = require("../src/config/db");

(async () => {
  const instId = 3;
  const batchId = 83;
  const cases = [
    { grade: "Grade 9", stream: "Orange", learning_area: "Agriculture and Nutrition" },
    { grade: "Grade 8", stream: "Orange", learning_area: "English/KSL" },
    { grade: "Grade 9", stream: "Yellow", learning_area: "English/KSL" }
  ];
  for (const c of cases) {
    const res = await wf.getMarksEntrySessionScriptPrint(query, instId, "test-session", 1, {
      batch_id: batchId,
      ...c,
      role: "HEAD_OF_INSTITUTION_2"
    });
    if (res.error) {
      console.log(`FAIL ${c.grade} ${c.stream} ${c.learning_area}: ${res.error}`);
      continue;
    }
    const html = res.print_html || "";
    const dashCount = (html.match(/>\s*—\s*</g) || []).length;
    const numCount = (html.match(/>\s*\d+(?:\.\d+)?\s*</g) || []).length;
    console.log(`OK ${c.grade} ${c.stream} ${c.learning_area}: numeric cells=${numCount} dashes=${dashCount}`);
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
