#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

function normalizeTimetableDateKey(dateStr) {
  if (!dateStr) return "—";
  const s = String(dateStr).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : s;
}

function normalizeTimetableSlotSchedule(slot) {
  const s = { ...(slot || {}) };
  const date = normalizeTimetableDateKey(s.date);
  if (date && date !== "—") s.date = date;
  let start = String(s.time_start || "").trim();
  let end = String(s.time_end || "").trim();
  if ((!start || !end) && s.time) {
    const m = String(s.time).match(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/);
    if (m) { start = start || m[1]; end = end || m[2]; }
  }
  if (start && end) {
    s.time_start = start;
    s.time_end = end;
    s.time = `${start} – ${end}`;
  }
  return s;
}

function transformTimetableSlotForExport(slot) {
  let s = normalizeTimetableSlotSchedule(slot || {});
  const g = String(s.grade || "").trim();
  if ((g === "Grade 7" || g === "Grade 8") && /integrated science/i.test(String(s.learning_area || ""))) {
    if (String(s.paper || "").toUpperCase() === "PP2") return null;
    s = { ...s, paper: "" };
  }
  return s;
}

function timetableSlotShortLabel(slot) {
  const la = String(slot?.learning_area || "—").trim();
  const abbrev = { "Social Studies": "SST", "Agriculture": "AGR", "Christian Religious Education": "CRE" };
  return abbrev[la] || la;
}

function timetableSessionColumnIndex(slot) {
  const s = normalizeTimetableSlotSchedule(slot || {});
  let start = String(s.time_start || "").trim();
  if (!start && s.time) {
    const m = String(s.time).match(/(\d{1,2}:\d{2})/);
    start = m ? m[1] : "";
  }
  if (!start) return -1;
  const parts = start.split(":").map(Number);
  const mins = parts[0] * 60 + (parts[1] || 0);
  if (mins < 10 * 60 + 25) return 0;
  if (mins < 13 * 60) return 1;
  return 2;
}

function slotsByUniformSessionColumns(daySlots) {
  const cols = ["", "", ""];
  (daySlots || []).forEach((s) => {
    const idx = timetableSessionColumnIndex(s);
    if (idx < 0 || idx > 2) return;
    const label = timetableSlotShortLabel(s);
    cols[idx] = cols[idx] && cols[idx] !== label ? `${cols[idx]} / ${label}` : label;
  });
  return cols;
}

(async () => {
  const r = await query("SELECT schedule_json FROM exam_timetable_schedules WHERE id = 5 LIMIT 1");
  let sj = r[0].schedule_json;
  if (typeof sj === "string") sj = JSON.parse(sj);
  const slots = (sj.slots || []).map(transformTimetableSlotForExport).filter(Boolean);
  const targets = [
    { g: "Grade 9", d: "2026-07-17" },
    { g: "Grade 8", d: "2026-07-21" },
    { g: "Grade 7", d: "2026-07-21" }
  ];
  for (const t of targets) {
    const daySlots = slots.filter((s) => s.grade === t.g && normalizeTimetableDateKey(s.date) === t.d);
    const cols = slotsByUniformSessionColumns(daySlots);
    console.log(t.g, t.d, "cols=", JSON.stringify(cols), "slots=", daySlots.map((s) => `${s.learning_area}@${s.time_start}`).join(", "));
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
