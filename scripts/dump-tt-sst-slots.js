#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const r = await query("SELECT id, schedule_json FROM exam_timetable_schedules WHERE id = 5 LIMIT 1");
  if (!r.length) { console.log("no timetable id 5"); process.exit(0); }
  let sj = r[0].schedule_json;
  if (typeof sj === "string") sj = JSON.parse(sj);
  console.log("total slots", (sj.slots || []).length);
  const targets = [
    { g: "Grade 9", d: "2026-07-17" },
    { g: "Grade 8", d: "2026-07-21" },
    { g: "Grade 7", d: "2026-07-21" }
  ];
  for (const t of targets) {
    const hits = (sj.slots || []).filter((s) => s.grade === t.g && String(s.date || "").slice(0, 10) === t.d);
    console.log("---", t.g, t.d, "count=" + hits.length);
    hits.forEach((s) => console.log(JSON.stringify({
      la: s.learning_area,
      paper: s.paper,
      start: s.time_start,
      end: s.time_end,
      inv: s.invigilators_by_stream
    })));
  }
  const sstAll = (sj.slots || []).filter((s) => /social studies/i.test(s.learning_area || ""));
  console.log("SST total", sstAll.length);
  sstAll.forEach((s) => console.log(s.grade, s.date, s.time_start, s.learning_area));
  const byG = {};
  (sj.slots || []).forEach((s) => { byG[s.grade] = (byG[s.grade] || 0) + 1; });
  console.log("per grade", JSON.stringify(byG));
  ["Grade 9", "Grade 8", "Grade 7"].forEach((g) => {
    console.log(g, "all dates:", (sj.slots || []).filter((s) => s.grade === g).map((s) => `${s.date?.slice(0, 10)} ${s.learning_area}@${s.time_start || "?"}`).join(" | "));
  });
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
