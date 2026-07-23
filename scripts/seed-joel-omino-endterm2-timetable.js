#!/usr/bin/env node
"use strict";

require("dotenv").config();
const { query } = require("../src/config/db");
const { registerLegacyBatch } = require("../src/services/legacyExamBatchService");
const { buildScheduleJson } = require("./data/joel-omino-endterm2-timetable-slots");

const JOEL_CODE = "042/CS/001";
const PREFERRED_BATCHES = [
  "26-27-02-ET-SEL-001",
  "26-27-02-ET-ALL-001"
];
const ACTOR_USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

async function resolveInstitutionId() {
  const rows = await query(
    `SELECT id, institution_name FROM institutions WHERE institution_code = ? OR id = 3 LIMIT 1`,
    [JOEL_CODE]
  );
  if (!rows.length) throw new Error(`Institution not found (${JOEL_CODE})`);
  return Number(rows[0].id);
}

async function findBatchByNumber(institutionId, batchNumber) {
  const rows = await query(
    `SELECT id, batch_number, term, exam_session, grade, status
     FROM exam_batch_numbers
     WHERE institution_id = ? AND batch_number = ?
     LIMIT 1`,
    [institutionId, batchNumber]
  );
  return rows[0] || null;
}

async function resolveEndTerm2Batch(institutionId) {
  for (const batchNumber of PREFERRED_BATCHES) {
    const row = await findBatchByNumber(institutionId, batchNumber);
    if (row) return row;
  }

  const latest = await query(
    `SELECT id, batch_number, term, exam_session, grade, status
     FROM exam_batch_numbers
     WHERE institution_id = ?
       AND term LIKE '%2%'
       AND (exam_session LIKE '%End Term%' OR exam_session LIKE '%End term%')
     ORDER BY id DESC
     LIMIT 1`,
    [institutionId]
  );
  if (latest.length) return latest[0];

  console.log("[IMIS] Creating batch 26-27-02-ET-ALL-001…");
  const created = await registerLegacyBatch(
    institutionId,
    {
      academic_year: "2026/2027",
      term: "Term 2",
      exam_session: "End Term",
      grade: "All",
      grade_code: "ALL",
      batch_number: "26-27-02-ET-ALL-001",
      source: "joel_omino_endterm2_timetable_seed"
    },
    ACTOR_USER_ID
  );
  if (created.error) throw new Error(created.error);
  return findBatchByNumber(institutionId, created.batch_number);
}

async function migrateTimetableToSelBatch(institutionId, selBatchId) {
  const allBatch = await findBatchByNumber(institutionId, "26-27-02-ET-ALL-001");
  if (!allBatch || Number(allBatch.id) === Number(selBatchId)) return null;
  const onAll = await query(
    `SELECT id FROM exam_timetable_schedules
     WHERE institution_id = ? AND batch_id = ? AND status != 'archived'
     ORDER BY id DESC LIMIT 1`,
    [institutionId, allBatch.id]
  );
  if (!onAll.length) return null;
  const onSel = await query(
    `SELECT id FROM exam_timetable_schedules
     WHERE institution_id = ? AND batch_id = ? AND status != 'archived'
     LIMIT 1`,
    [institutionId, selBatchId]
  );
  if (onSel.length) {
    await query(`UPDATE exam_timetable_schedules SET status='archived', updated_at=NOW() WHERE id=?`, [onSel[0].id]);
  }
  await query(
    `UPDATE exam_timetable_schedules SET batch_id = ?, updated_at = NOW() WHERE id = ?`,
    [selBatchId, onAll[0].id]
  );
  return { moved_id: onAll[0].id, from_batch: allBatch.batch_number, to_batch_id: selBatchId };
}

async function upsertTimetable(institutionId, batchId, scheduleJson) {
  const existing = await query(
    `SELECT id, schedule_json FROM exam_timetable_schedules
     WHERE institution_id = ? AND batch_id = ? AND status != 'archived'
     ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  );
  let merged = scheduleJson;
  if (existing.length) {
    let oldJson = existing[0].schedule_json;
    if (typeof oldJson === "string") {
      try { oldJson = JSON.parse(oldJson); } catch (_) { oldJson = {}; }
    }
    merged = mergeTimetableScheduleJson(scheduleJson, oldJson || {});
  }
  const payload = JSON.stringify(merged);
  if (existing.length) {
    await query(
      `UPDATE exam_timetable_schedules SET schedule_json = ?, status = 'published', updated_at = NOW() WHERE id = ?`,
      [payload, existing[0].id]
    );
    return { id: existing[0].id, updated: true, slot_count: merged.slots.length };
  }
  const result = await query(
    `INSERT INTO exam_timetable_schedules (institution_id, batch_id, schedule_json, status, created_by)
     VALUES (?, ?, ?, 'published', ?)`,
    [institutionId, batchId, payload, ACTOR_USER_ID]
  );
  return { id: result.insertId, updated: false, slot_count: merged.slots.length };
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
  const institutionId = await resolveInstitutionId();
  const batch = await resolveEndTerm2Batch(institutionId);
  const migrated = await migrateTimetableToSelBatch(institutionId, batch.id);
  const scheduleJson = buildScheduleJson();
  const saved = await upsertTimetable(institutionId, batch.id, scheduleJson);

  console.log(JSON.stringify({
    institution_id: institutionId,
    batch_id: batch.id,
    batch_number: batch.batch_number,
    term: batch.term,
    exam_session: batch.exam_session,
    timetable_id: saved.id,
    updated: saved.updated,
    migrated,
    slot_count: saved.slot_count,
    grades: [...new Set(scheduleJson.slots.map((s) => s.grade))].sort()
  }, null, 2));
  console.log(`[IMIS] End Term Two timetable ${saved.updated ? "updated" : "created"} (id=${saved.id}, ${saved.slot_count} slots).`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Timetable seed failed:", err.message || err);
  process.exit(1);
});
