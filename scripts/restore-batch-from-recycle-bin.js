#!/usr/bin/env node
"use strict";

/**
 * Restore a deleted exam batch from recycle_bin_items.
 * Fixes legacy entity_name exam_batch_number → exam_batch_numbers.
 *
 * Usage:
 *   node scripts/restore-batch-from-recycle-bin.js --batch 26-27-02-ET-SEL-001
 *   node scripts/restore-batch-from-recycle-bin.js --recycle-id 42
 *   node scripts/restore-batch-from-recycle-bin.js --batch 26-27-02-ET-SEL-001 --institution 3
 */

require("dotenv").config();
const { query } = require("../src/config/db");

const RECYCLE_JSON_COLUMNS = new Set(["batch_json", "mapping_json", "schedule_json", "plan_json"]);

function arg(name, fallback = "") {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx === -1) return fallback;
  return String(process.argv[idx + 1] || "").trim() || fallback;
}

function parsePayload(raw) {
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(String(raw));
  } catch (_) {
    return null;
  }
}

function normalizeRecycleValue(columnName, value) {
  if (value === null || value === undefined) return value;
  if (RECYCLE_JSON_COLUMNS.has(columnName) && typeof value === "object") {
    return JSON.stringify(value);
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value.trim())) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      const pad = (n) => String(n).padStart(2, "0");
      return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
    }
  }
  return value;
}

function prepareInsert(payload, columns) {
  const source = { ...(payload || {}) };
  delete source.__recycle_meta;
  const out = {};
  for (const col of columns) {
    if (!Object.prototype.hasOwnProperty.call(source, col)) continue;
    out[col] = normalizeRecycleValue(col, source[col]);
  }
  return out;
}

async function getTableColumns(tableName) {
  const rows = await query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tableName]
  );
  return rows.map((r) => r.COLUMN_NAME);
}

async function findRecycleItem({ recycleId, batchNumber, institutionId }) {
  if (recycleId) {
    const rows = await query(
      `SELECT * FROM recycle_bin_items WHERE id = ? AND status = 'TRASHED' LIMIT 1`,
      [recycleId]
    );
    return rows[0] || null;
  }
  const params = [institutionId];
  let sql = `SELECT * FROM recycle_bin_items
    WHERE institution_id = ?
      AND entity_name IN ('exam_batch_number', 'exam_batch_numbers')
      AND status = 'TRASHED'`;
  if (batchNumber) {
    sql += ` AND archived_payload_json LIKE ?`;
    params.push(`%${batchNumber}%`);
  }
  sql += ` ORDER BY deleted_at DESC LIMIT 1`;
  const rows = await query(sql, params);
  return rows[0] || null;
}

async function restoreRecycleItem(item) {
  const tableName = "exam_batch_numbers";
  const columns = await getTableColumns(tableName);
  if (!columns.length) throw new Error("exam_batch_numbers table not found.");

  const payload = parsePayload(item.archived_payload_json);
  if (!payload) throw new Error("Invalid archived payload.");

  const insertPayload = prepareInsert(payload, columns);
  if (!Object.keys(insertPayload).length) {
    throw new Error("No matching columns in archived payload.");
  }

  const instId = Number(insertPayload.institution_id || item.institution_id || 0);
  const batchNumber = String(insertPayload.batch_number || "").trim();
  if (!batchNumber) throw new Error("Archived batch has no batch_number.");

  const existing = await query(
    `SELECT id, status FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [instId, batchNumber]
  );
  if (existing.length) {
    return {
      restored: false,
      already_exists: true,
      batch_id: existing[0].id,
      batch_number: batchNumber,
      status: existing[0].status
    };
  }

  const recordId = Number(insertPayload.id || item.entity_id || 0);
  if (recordId) {
    const idTaken = await query(`SELECT id FROM exam_batch_numbers WHERE id = ? LIMIT 1`, [recordId]);
    if (idTaken.length) delete insertPayload.id;
  }

  const cols = Object.keys(insertPayload);
  const placeholders = cols.map(() => "?").join(", ");
  const result = await query(
    `INSERT INTO exam_batch_numbers (${cols.join(", ")}) VALUES (${placeholders})`,
    cols.map((c) => insertPayload[c])
  );

  await query(
    `UPDATE recycle_bin_items SET status = 'RESTORED', restored_at = NOW() WHERE id = ?`,
    [item.id]
  );

  return {
    restored: true,
    recycle_bin_id: item.id,
    batch_id: result.insertId || recordId || null,
    batch_number: batchNumber,
    institution_id: instId
  };
}

async function reseedSelBatch(institutionId = 3) {
  const { buildScheduleJson } = require("./data/joel-omino-endterm2-timetable-slots");
  const SEL_BATCH = "26-27-02-ET-SEL-001";
  const ALL_BATCH = "26-27-02-ET-ALL-001";
  const GRADES = ["Grade 9", "Grade 8", "Grade 7", "Grade 6", "Grade 5", "Grade 4", "Grade 3", "Grade 2", "Grade 1"];

  const existing = await query(
    `SELECT id, status FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [institutionId, SEL_BATCH]
  );
  if (existing.length) {
    return {
      restored: false,
      already_exists: true,
      batch_id: existing[0].id,
      batch_number: SEL_BATCH,
      status: existing[0].status,
      source: "reseed_check"
    };
  }

  const allRow = await query(
    `SELECT batch_json, academic_year, term, exam_session FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [institutionId, ALL_BATCH]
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
    source: "restore_batch_reseed_sel"
  };

  const mapRes = await query(
    `INSERT INTO exam_assessment_mappings
      (institution_id, academic_year, term, exam_session, grade, status, mapping_json, created_by)
     VALUES (?, ?, ?, ?, 'Selected', 'confirmed', ?, 1)`,
    [
      institutionId,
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
      institutionId,
      mapRes.insertId,
      SEL_BATCH,
      batchJson.academic_year,
      batchJson.term,
      batchJson.exam_session,
      JSON.stringify(batchJson)
    ]
  );

  return {
    restored: true,
    reseeded: true,
    batch_id: ins.insertId,
    batch_number: SEL_BATCH,
    institution_id: institutionId,
    mapping_id: mapRes.insertId,
    source: "reseed_sel"
  };
}

async function main() {
  const batchNumber = arg("batch");
  const recycleId = Number(arg("recycle-id", "0")) || null;
  const institutionId = Number(arg("institution", "3")) || 3;
  const allowReseed = process.argv.includes("--reseed") || process.argv.includes("--reseed-sel");

  if (!batchNumber && !recycleId) {
    console.error("Provide --batch <number> or --recycle-id <id>");
    process.exit(1);
  }

  const item = await findRecycleItem({ recycleId, batchNumber, institutionId });
  if (!item) {
    if (allowReseed && batchNumber === "26-27-02-ET-SEL-001") {
      const result = await reseedSelBatch(institutionId);
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.restored || result.already_exists ? 0 : 1);
    }
    console.error(`No trashed recycle-bin item found for batch=${batchNumber || "n/a"} institution=${institutionId}.`);
    console.error("Tip: retry with --reseed for 26-27-02-ET-SEL-001 if recycle bin is empty.");
    process.exit(1);
  }

  const result = await restoreRecycleItem(item);
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.restored || result.already_exists ? 0 : 1);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
