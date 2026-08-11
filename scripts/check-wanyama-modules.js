#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const mods = await query(
    `SELECT module_key, granted
     FROM institution_module_grants
     WHERE institution_id = 4
     ORDER BY module_key`
  );
  const exam = mods.filter((m) => /exam|mark|academic|cbc/i.test(m.module_key));
  console.log(JSON.stringify({ total: mods.length, exam_modules: exam }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
