#!/usr/bin/env node
"use strict";

require("dotenv").config();
const { query } = require("../src/config/db");
const { buildScheduleJson } = require("./data/joel-omino-endterm2-timetable-slots");

const INSTITUTION_ID = 3;
const SEL_BATCH = "26-27-02-ET-SEL-001";
const ALL_BATCH = "26-27-02-ET-ALL-001";
const GRADES = ["Grade 9", "Grade 8", "Grade 7", "Grade 6", "Grade 5", "Grade 4", "Grade 3", "Grade 2", "Grade 1"];

async function ensureSelBatch() {
  const existing = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [INSTITUTION_ID, SEL_BATCH]
  );
  if (existing.length) return existing[0].id;

  const allRow = await query(
    `SELECT batch_json, academic_year, term, exam_session FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [INSTITUTION_ID, ALL_BATCH]
  );
  const base = allRow[0] || {
    academic_year: "2026/2027",
    term: "Term 2",
    exam_session: "End Term",
    batch_json: {}
  };
  const selectedGrades = GRADES.map((g) => ({ grade: g, streams: ["All"] }));
  const batchJson = {
    ...(typeof base.batch_json === "string" ? JSON.parse(base.batch_json) : base.batch_json || {}),
    academic_year: base.academic_year || "2026/2027",
    term: base.term || "Term 2",
    exam_session: base.exam_session || "End Term",
    grade: "Selected",
    batch_mode: "selected_grades",
    selected_grades: selectedGrades,
    grade_count: GRADES.length,
    source: "joel_omino_endterm2_sel_batch_seed"
  };

  const mapRes = await query(
    `INSERT INTO exam_assessment_mappings
      (institution_id, academic_year, term, exam_session, grade, status, mapping_json, created_by)
     VALUES (?, ?, ?, ?, 'Selected', 'confirmed', ?, 1)`,
    [
      INSTITUTION_ID,
      batchJson.academic_year,
      batchJson.term,
      batchJson.exam_session,
      JSON.stringify({ selected_grades: true, grades: GRADES, manual_batch: true })
    ]
  );

  const ins = await query(
    `INSERT INTO exam_batch_numbers
      (institution_id, mapping_id, batch_number, grade, academic_year, term, exam_session, batch_json, status, created_by)
     VALUES (?, ?, ?, 'Selected', ?, ?, ?, ?, 'active', 1)`,
    [
      INSTITUTION_ID,
      mapRes.insertId,
      SEL_BATCH,
      batchJson.academic_year,
      batchJson.term,
      batchJson.exam_session,
      JSON.stringify(batchJson)
    ]
  );
  return ins.insertId;
}

async function upsertTimetableForBatch(batchId) {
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
  await query(
    `UPDATE exam_timetable_schedules SET status = 'archived', updated_at = NOW()
     WHERE institution_id = ? AND batch_id = ? AND id != ? AND status != 'archived'`,
    [INSTITUTION_ID, batchId, ttId]
  );
  return ttId;
}

function timetableSlotMergeKey(s) {
  const date = String(s?.date || "").slice(0, 10);
  return `${String(s?.grade || "").trim()}|${String(s?.learning_area || "").trim()}|${String(s?.paper || "").trim()}|${date}`;
}

function mergeTimetableScheduleJson(fresh, old) {
  const oldSlots = old?.slots || [];
  const oldMap = new Map();
  oldSlots.forEach((s) => {
    oldMap.set(timetableSlotMergeKey(s), s);
    if (/integrated science/i.test(String(s?.learning_area || ""))) {
      const date = String(s?.date || "").slice(0, 10);
      oldMap.set(`${s.grade}|Integrated Science||${date}`, s);
    }
  });
  const slots = (fresh.slots || []).map((s) => {
    const hit = oldMap.get(timetableSlotMergeKey(s))
      || (/integrated science/i.test(String(s?.learning_area || ""))
        ? oldMap.get(`${s.grade}|Integrated Science|PP1|${String(s.date || "").slice(0, 10)}`)
        : null);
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
  return {
    ...fresh,
    grade_supervisors: { ...(fresh.grade_supervisors || {}), ...(old.grade_supervisors || {}) },
    slots
  };
}

async function main() {
  const selId = await ensureSelBatch();
  const allRow = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [INSTITUTION_ID, ALL_BATCH]
  );
  const ttId = await upsertTimetableForBatch(selId);
  console.log(JSON.stringify({
    sel_batch_id: selId,
    sel_batch_number: SEL_BATCH,
    all_batch_id: allRow[0]?.id || null,
    timetable_id: ttId,
    slot_count: buildScheduleJson().slots.length
  }, null, 2));
  process.exit(0);
}

module.exports = { ensureSelBatch, INSTITUTION_ID, SEL_BATCH };

if (require.main === module) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
