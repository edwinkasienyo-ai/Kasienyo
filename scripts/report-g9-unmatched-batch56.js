#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
for (const s of ["english", "kiswahili", "integrated_science"]) {
  const p = path.join(__dirname, "data", `g9-${s}-session-import-report.json`);
  if (!fs.existsSync(p)) continue;
  const r = JSON.parse(fs.readFileSync(p, "utf8"));
  console.log(`\n=== ${s.toUpperCase()} unmatched (${(r.unmatched_in_db||[]).length}) ===`);
  (r.unmatched_in_db || []).forEach((u) => console.log(`  ${u.stream} | ${u.name} | ${u.pp1}/${u.pp2}`));
}

(async () => {
  const names = ["MARGARET", "POLYCARP", "MICHELLE", "PRINCESS", "KOCH", "FABRIG", "VIDAH", "TRIZ", "LENOX BILDAD"];
  for (const n of names) {
    const rows = await query(
      `SELECT id, full_name, stream FROM learners WHERE institution_id=3 AND grade='Grade 9'
       AND UPPER(full_name) LIKE ? ORDER BY stream, full_name LIMIT 10`,
      [`%${n}%`]
    );
    if (rows.length) {
      console.log(`\nDB matches for ${n}:`);
      rows.forEach((r) => console.log(`  ${r.stream} | ${r.full_name} (#${r.id})`));
    }
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
