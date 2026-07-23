#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  for (const [g, s] of [["Grade 8", "Orange"], ["Grade 8", "Blue"], ["Grade 9", "Orange"]]) {
    const rows = await query(
      "SELECT full_name FROM learners WHERE institution_id=3 AND grade=? AND stream=? AND status='Active' ORDER BY full_name",
      [g, s]
    );
    console.log(`\n=== ${g} ${s} (${rows.length}) ===`);
    rows.forEach((r) => console.log(r.full_name));
  }
  process.exit(0);
})();
