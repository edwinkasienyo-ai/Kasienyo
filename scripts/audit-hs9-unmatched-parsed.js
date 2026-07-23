#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { buildInstitutionMeritReport } = require("../src/services/institutionMeritReportService");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { buildParsedLearnerLookup, matchDbLearnerToParsed } = require("../src/services/joelOminoLearnerMatch");

(async () => {
  const json = JSON.parse(fs.readFileSync(path.join(__dirname, "data/joel-omino-parsed/headstart-g9-term2-2026.json"), "utf8"));
  const parsed = json.grades?.[9]?.learners || [];
  const lookup = buildParsedLearnerLookup(parsed);
  const db = await query(`SELECT id, full_name, stream FROM learners WHERE institution_id=3 AND grade='Grade 9'`);
  const unmatched = parsed.filter((p) => {
    const hit = db.find((d) => {
      const m = matchDbLearnerToParsed(d, lookup);
      return m && normalizeName(m.full_name) === normalizeName(p.full_name);
    });
    return !hit;
  });
  console.log("Parsed not linked to DB:", unmatched.length);
  unmatched.forEach((p) => console.log(p.stream, p.full_name, "total", p.total));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
