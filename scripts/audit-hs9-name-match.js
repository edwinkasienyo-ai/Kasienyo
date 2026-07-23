#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const fs = require("fs");
const path = require("path");

(async () => {
  const json = JSON.parse(fs.readFileSync(path.join(__dirname, "data/joel-omino-parsed/headstart-g9-term2-2026.json"), "utf8"));
  const parsed = json.grades?.[9]?.learners || json.grades?.["9"]?.learners || [];
  const db = await query(
    `SELECT id, full_name, stream, admission_number FROM learners
     WHERE institution_id=3 AND grade='Grade 9'
       AND (status IS NULL OR status='' OR LOWER(status) IN ('active','in session','in_session'))`
  );

  const parsedKeys = new Set(parsed.map((l) => `${l.stream}|${normalizeName(l.full_name)}`));
  const dbKeys = new Map(db.map((l) => [`${l.stream}|${normalizeName(l.full_name)}`, l]));

  const unmatchedParsed = parsed.filter((l) => !dbKeys.has(`${l.stream}|${normalizeName(l.full_name)}`));
  const unmatchedDb = db.filter((l) => !parsedKeys.has(`${l.stream}|${normalizeName(l.full_name)}`));

  console.log("Parsed:", parsed.length, "DB active G9:", db.length);
  console.log("Parsed not in DB (exact name):", unmatchedParsed.length);
  unmatchedParsed.slice(0, 15).forEach((l) => console.log(" ", l.stream, l.full_name));

  console.log("DB not in parsed (exact name):", unmatchedDb.length);
  unmatchedDb.slice(0, 20).forEach((l) => console.log(" ", l.stream, l.full_name, l.admission_number));

  const standley = unmatchedDb.find((l) => /STANDLEY/i.test(l.full_name));
  const stanleyParsed = parsed.find((l) => /STANLEY OCHIENG/i.test(l.full_name));
  console.log("\nStandley DB:", standley);
  console.log("Stanley parsed:", stanleyParsed ? { name: stanleyParsed.full_name, total: stanleyParsed.total, stream: stanleyParsed.stream } : null);

  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
