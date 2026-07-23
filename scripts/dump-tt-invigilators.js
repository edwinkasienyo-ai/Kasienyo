#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const r = await query("SELECT id, schedule_json FROM exam_timetable_schedules WHERE id = 5 LIMIT 1");
  if (!r.length) { console.log("no timetable id 5"); process.exit(0); }
  let sj = r[0].schedule_json;
  if (typeof sj === "string") sj = JSON.parse(sj);
  const byG = {};
  (sj.slots || []).forEach((s) => {
    const g = s.grade || "?";
    if (!byG[g]) byG[g] = new Set();
    Object.entries(s.invigilators_by_stream || {}).forEach(([k, v]) => {
      if (v) byG[g].add(`${k}: ${v}`);
    });
    (s.invigilators || []).filter(Boolean).forEach((n) => byG[g].add(`legacy: ${n}`));
  });
  Object.keys(byG).sort().forEach((g) => {
    console.log(g, "=>", [...byG[g]].join("  |  ") || "(NONE)");
  });
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
