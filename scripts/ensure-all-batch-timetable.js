#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { buildScheduleJson } = require("./data/joel-omino-endterm2-timetable-slots");

const INSTITUTION_ID = 3;
const ALL_BATCH = "26-27-02-ET-ALL-001";

function timetableSlotMergeKey(s) {
  const date = String(s?.date || "").slice(0, 10);
  return `${String(s?.grade || "").trim()}|${String(s?.learning_area || "").trim()}|${String(s?.paper || "").trim()}|${date}`;
}

function mergeTimetableScheduleJson(fresh, old) {
  const oldSlots = old?.slots || [];
  const oldMap = new Map();
  oldSlots.forEach((s) => oldMap.set(timetableSlotMergeKey(s), s));
  const slots = (fresh.slots || []).map((s) => {
    const hit = oldMap.get(timetableSlotMergeKey(s));
    if (!hit) return s;
    const inv = hit.invigilators_by_stream || {};
    const hasInv = Object.values(inv).some(Boolean) || (hit.invigilators || []).length || hit.invigilator;
    if (!hasInv) return s;
    return {
      ...s,
      invigilators_by_stream: { ...(s.invigilators_by_stream || {}), ...inv },
      invigilators: (hit.invigilators || []).length ? hit.invigilators : s.invigilators,
      invigilator: hit.invigilator || s.invigilator
    };
  });
  return { ...fresh, grade_supervisors: { ...(fresh.grade_supervisors || {}), ...(old.grade_supervisors || {}) }, slots };
}

(async () => {
  const batch = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [INSTITUTION_ID, ALL_BATCH]
  );
  if (!batch.length) {
    console.log("ALL batch not found");
    process.exit(0);
  }
  const batchId = batch[0].id;
  const fresh = buildScheduleJson();
  const existing = await query(
    `SELECT id, schedule_json FROM exam_timetable_schedules WHERE institution_id = ? AND batch_id = ? AND status != 'archived' ORDER BY id DESC LIMIT 1`,
    [INSTITUTION_ID, batchId]
  );
  let scheduleJson = fresh;
  if (existing.length) {
    let oldJson = existing[0].schedule_json;
    if (typeof oldJson === "string") {
      try { oldJson = JSON.parse(oldJson); } catch (_) { oldJson = {}; }
    }
    scheduleJson = mergeTimetableScheduleJson(fresh, oldJson || {});
  }
  const payload = JSON.stringify(scheduleJson);
  let ttId;
  if (existing.length) {
    await query(`UPDATE exam_timetable_schedules SET schedule_json = ?, status = 'published', updated_at = NOW() WHERE id = ?`, [payload, existing[0].id]);
    ttId = existing[0].id;
  } else {
    const res = await query(
      `INSERT INTO exam_timetable_schedules (institution_id, batch_id, schedule_json, status, created_by) VALUES (?, ?, ?, 'published', 1)`,
      [INSTITUTION_ID, batchId, payload]
    );
    ttId = res.insertId;
  }
  console.log(JSON.stringify({ batch_id: batchId, timetable_id: ttId, slot_count: scheduleJson.slots.length }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
