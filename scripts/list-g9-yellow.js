#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const rows = await query(
    "SELECT full_name FROM learners WHERE institution_id=3 AND grade='Grade 9' AND stream='Yellow' AND status='Active' ORDER BY full_name"
  );
  console.log("G9 Yellow learners:", rows.length);
  rows.forEach((r) => console.log(r.full_name));
  process.exit(0);
})();
