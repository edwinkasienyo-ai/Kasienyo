#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const tables = [
    ["exam_results_batches", "institution_id"],
    ["exam_results_batch_marks", "institution_id"],
    ["results_batches", "institution_id"],
    ["exam_marks", "institution_id"],
    ["mark_verification", "institution_id"]
  ];
  const out = {};
  for (const [t, col] of tables) {
    try {
      out[t] = await query(`SELECT COUNT(*) n FROM ${t} WHERE ${col}=4`);
    } catch (e) {
      out[t] = { error: e.message };
    }
  }
  const audit = await query(
    `SELECT action, COUNT(*) n FROM audit_logs WHERE institution_id=4 GROUP BY action ORDER BY n DESC LIMIT 15`
  ).catch(() => []);
  process.stdout.write(JSON.stringify({ counts: out, audit }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
