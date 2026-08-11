#!/usr/bin/env node
"use strict";
/**
 * Seed Wanyama Comprehensive School exam batches (Term 2 End Term + Mid Term).
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const { query } = require("../src/config/db");

function institutionBatchCode(spec) {
  const letter = String(spec.institution_letter || "").trim();
  const code = String(spec.institution_code || WANYAMA_CODE).trim();
  const compact = String(spec.batch_number || "").trim();
  if (letter && compact) return `${code}-${letter}-${compact}`;
  return compact;
}

const WANYAMA_CODE = "043/CS/001";
const WANYAMA_BATCHES = [
  {
    batch_number: "26-27-02-ET-SEL-001",
    institution_code: WANYAMA_CODE,
    institution_letter: "A",
    academic_year: "2026/2027",
    term: "Term 2",
    exam_type: "End Term",
    exam_session: "End Term 2",
    grade: "Selected",
    grades_label: "Grade 1 — Grade 9",
    status: "active",
    entry_open: true,
    mandatory: true
  },
  {
    batch_number: "26-27-02-MT-ALL-001",
    institution_code: WANYAMA_CODE,
    institution_letter: "B",
    academic_year: "2026/2027",
    term: "Term 2",
    exam_type: "Mid Term",
    exam_session: "Mid Term",
    grade: "All",
    grades_label: "Grade 1 — Grade 9",
    status: "active",
    entry_open: true
  },
  {
    batch_number: "26-27-02-ET-ALL-001",
    institution_code: WANYAMA_CODE,
    institution_letter: "C",
    academic_year: "2026/2027",
    term: "Term 2",
    exam_type: "End Term",
    exam_session: "End Term All Grades",
    grade: "All",
    grades_label: "Grade 1 — Grade 9",
    status: "active",
    entry_open: true
  }
];

async function resolveInstitutionId() {
  const rows = await query(
    `SELECT id FROM institutions WHERE institution_code = ? OR LOWER(institution_name) LIKE '%wanyama%' ORDER BY id LIMIT 1`,
    [WANYAMA_CODE]
  );
  return Number(rows[0]?.id || 0);
}

async function upsertBatch(institutionId, spec, actorUserId = 1) {
  const batchJson = {
    academic_year: spec.academic_year,
    term: spec.term,
    exam_session: spec.exam_session,
    exam_type: spec.exam_type,
    grade: spec.grade,
    grades_label: spec.grades_label,
    institution_code: spec.institution_code,
    institution_letter: spec.institution_letter,
    institution_batch_code: institutionBatchCode(spec),
    compact_batch_number: spec.batch_number,
    imported: true,
    source: "wanyama_batch_seed",
    entry_window: {
      active: true,
      start: "2026-07-01 00:00:00",
      end: "2026-12-31 23:59:59",
      opened_at: new Date().toISOString()
    },
    grade_memory: {
      streams: ["Orange", "Violet", "Yellow", "Blue", "All"],
      learning_areas: []
    }
  };

  const existing = await query(
    `SELECT id, mapping_id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [institutionId, spec.batch_number]
  );

  let mappingId = existing[0]?.mapping_id;
  if (!mappingId) {
    const mapResult = await query(
      `INSERT INTO exam_assessment_mappings
        (institution_id, academic_year, term, exam_session, grade, mapping_json, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
      [
        institutionId,
        spec.academic_year,
        spec.term,
        spec.exam_session,
        spec.grade,
        JSON.stringify({ imported: true, batch_number: spec.batch_number, institution_code: WANYAMA_CODE }),
        actorUserId
      ]
    ).catch(async () => {
      const r = await query(
        `INSERT INTO exam_assessment_mappings
          (institution_id, academic_year, term, exam_session, grade, mapping_json, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          spec.academic_year,
          spec.term,
          spec.exam_session,
          spec.grade,
          JSON.stringify({ imported: true, batch_number: spec.batch_number }),
          actorUserId
        ]
      );
      return r;
    });
    mappingId = mapResult.insertId;
  }

  if (existing[0]?.id) {
    await query(
      `UPDATE exam_batch_numbers
       SET mapping_id=?, grade=?, academic_year=?, term=?, exam_session=?, batch_json=?, status='active'
       WHERE id=? AND institution_id=?`,
      [
        mappingId,
        spec.grade,
        spec.academic_year,
        spec.term,
        spec.exam_session,
        JSON.stringify(batchJson),
        existing[0].id,
        institutionId
      ]
    );
    return { id: existing[0].id, batch_number: spec.batch_number, updated: true };
  }

  const batchResult = await query(
    `INSERT INTO exam_batch_numbers
      (institution_id, mapping_id, batch_number, grade, academic_year, term, exam_session, batch_json, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    [
      institutionId,
      mappingId,
      spec.batch_number,
      spec.grade,
      spec.academic_year,
      spec.term,
      spec.exam_session,
      JSON.stringify(batchJson),
      actorUserId
    ]
  );
  return { id: batchResult.insertId, batch_number: spec.batch_number, created: true };
}

(async () => {
  const institutionId = await resolveInstitutionId();
  if (!institutionId) throw new Error("Wanyama institution not found");

  const results = [];
  for (const spec of WANYAMA_BATCHES) {
    results.push(await upsertBatch(institutionId, spec));
  }

  const batches = await query(
    `SELECT id, batch_number, grade, term, exam_session, status FROM exam_batch_numbers
     WHERE institution_id = ? ORDER BY id`,
    [institutionId]
  );

  process.stdout.write(JSON.stringify({
    institution_id: institutionId,
    institution_code: WANYAMA_CODE,
    seeded: results,
    batches
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
