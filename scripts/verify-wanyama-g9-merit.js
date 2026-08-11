#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const merit = await query(
    `SELECT list_json FROM exam_merit_lists WHERE institution_id=4 AND batch_id=58 ORDER BY id DESC LIMIT 1`
  );
  let list = merit[0]?.list_json;
  if (typeof list === "string") list = JSON.parse(list);
  const g9 = (list?.entries || []).filter((e) => String(e.grade || "").includes("9"));
  g9.sort((a, b) => Number(a.position || 999) - Number(b.position || 999));
  process.stdout.write(JSON.stringify({
    entries: g9.length,
    top5: g9.slice(0, 5).map((e) => ({
      position: e.position,
      name: e.full_name || e.learner_name,
      total: e.total,
      mean: e.mean
    }))
  }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
