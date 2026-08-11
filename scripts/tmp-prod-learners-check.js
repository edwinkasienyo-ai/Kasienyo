#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");

(async () => {
  const learners = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=3 AND status='Active' AND grade='Grade 9' LIMIT 10`
  );
  console.log("sample", JSON.stringify(learners, null, 2));
  const all = await query(
    `SELECT id, full_name, stream FROM learners WHERE institution_id=3 AND status='Active' AND grade='Grade 9'`
  );
  console.log("total G9", all.length);
  const streams = [...new Set(all.map((l) => l.stream))];
  console.log("streams", streams);
  const m = matchParsedLearnerToDb({ full_name: "ARNOLD ODHIAMBO", stream: "Blue" }, all);
  console.log("arnold match", m);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
