#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  for (const [g, s] of [["Grade 8", "Orange"], ["Grade 8", "Blue"], ["Grade 9", "Yellow"], ["Grade 9", "Orange"]]) {
    const r = await query(
      "SELECT COUNT(1) AS c FROM learners WHERE institution_id=3 AND grade=? AND stream=? AND status='Active'",
      [g, s]
    );
    console.log(g, s, "count=", r[0].c);
  }
  process.exit(0);
})();
