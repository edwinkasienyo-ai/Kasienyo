#!/usr/bin/env node
"use strict";
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const { query } = require("../src/config/db");
(async () => {
  const cols = await query("SHOW COLUMNS FROM exam_marks_records");
  console.log("exam_marks_records:", cols.map((c) => c.Field).join(", "));
  const lcols = await query("SHOW COLUMNS FROM learners");
  console.log("learners:", lcols.map((c) => c.Field).join(", "));
  const reg = await query("SHOW COLUMNS FROM exam_candidate_registrations");
  console.log("exam_candidate_registrations:", reg.map((c) => c.Field).join(", "));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
