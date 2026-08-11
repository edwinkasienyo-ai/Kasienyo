#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");

const WANYAMA = 4;
const NAME_ALIASES = {
  "MICHEAL ONYANGO": "MICHEAEL ONYANGO",
  "MARION GORRETY.": "MARION GORRETY"
};

(async () => {
  const spec = JSON.parse(
    fs.readFileSync(path.join(__dirname, "data", "wanyama-g7-merit-2026-07.json"), "utf8")
  );
  const learners = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=? AND COALESCE(status,'active')='active' AND grade='Grade 7'`,
    [WANYAMA]
  );

  const byId = {};
  for (const row of spec.learners || []) {
    const rawName = NAME_ALIASES[row.name] || row.name;
    let learner = matchParsedLearnerToDb({ full_name: rawName, stream: "All" }, learners)
      || matchParsedLearnerToDb({ full_name: rawName }, learners);
    if (!learner && rawName === "SHARON") {
      learner = learners.find((l) => /^SHARON\b/i.test(String(l.full_name || "")));
    }
    if (!learner && rawName === "MARION GORRETY") {
      learner = learners.find((l) => /MARION\s+GORRETY/i.test(String(l.full_name || "")));
    }
    const id = learner?.id || "NONE";
    if (!byId[id]) byId[id] = [];
    byId[id].push({ file: row.name, db: learner?.full_name || null });
  }

  const dupes = Object.entries(byId).filter(([, names]) => names.length > 1);
  console.log(JSON.stringify({ dupes, all_ids: Object.keys(byId).length }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
