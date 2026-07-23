#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const r = await query("SELECT id, schedule_json FROM exam_timetable_schedules WHERE institution_id = 3 ORDER BY id DESC LIMIT 3");
  for (const row of r) {
    let sj = row.schedule_json;
    if (typeof sj === "string") sj = JSON.parse(sj);
    console.log("\n=== Timetable id", row.id, "slots:", (sj.slots || []).length, "===");
    const byGrade = {};
    (sj.slots || []).forEach((s) => {
      const g = s.grade || "?";
      if (!byGrade[g]) byGrade[g] = [];
      byGrade[g].push(s);
    });
    ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 9"].forEach((g) => {
      const list = (byGrade[g] || []).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.time_start).localeCompare(String(b.time_start)));
      console.log(`\n${g} (${list.length} slots):`);
      list.forEach((s) => console.log(`  ${String(s.date).slice(0, 10)} ${s.time_start || "?"}-${s.time_end || "?"} | ${s.learning_area}${s.paper ? " " + s.paper : ""}`));
    });
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
