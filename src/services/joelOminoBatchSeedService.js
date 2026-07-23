"use strict";

const { query } = require("../config/db");
const { JOEL_OMINO_BATCHES } = require("./joelOminoBatchRegistry");
const { JOEL_OMINO_CODE } = require("./institutionMeritReportService");

async function resolveJoelInstitutionId() {
  const rows = await query(
    `SELECT id FROM institutions WHERE institution_code = ? OR LOWER(institution_name) LIKE '%joel omino%' LIMIT 1`,
    [JOEL_OMINO_CODE]
  );
  return rows[0]?.id ? Number(rows[0].id) : null;
}

async function upsertJoelOminoBatch(institutionId, spec, actorUserId = 1) {
  const batchJson = {
    academic_year: spec.academic_year,
    term: spec.term,
    exam_session: spec.exam_session,
    exam_type: spec.exam_type,
    grade: spec.grade,
    grades_label: spec.grades_label,
    imported: true,
    source: "joel_omino_manual_batch",
    status_note: spec.note || null,
    grade_memory: {
      streams: ["Orange", "Violet", "Yellow", "Blue"],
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
        JSON.stringify({ imported: true, batch_number: spec.batch_number }),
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
      `UPDATE exam_batch_numbers SET mapping_id=?, grade=?, academic_year=?, term=?, exam_session=?, batch_json=?, status=? WHERE id=?`,
      [
        mappingId,
        spec.grade,
        spec.academic_year,
        spec.term,
        spec.exam_session,
        JSON.stringify(batchJson),
        spec.has_marks ? "active" : "active",
        existing[0].id
      ]
    );
    return { id: existing[0].id, batch_number: spec.batch_number, updated: true };
  }

  const batchResult = await query(
    `INSERT INTO exam_batch_numbers
      (institution_id, mapping_id, batch_number, grade, academic_year, term, exam_session, batch_json, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      mappingId,
      spec.batch_number,
      spec.grade,
      spec.academic_year,
      spec.term,
      spec.exam_session,
      JSON.stringify(batchJson),
      spec.has_marks ? "active" : "active",
      actorUserId
    ]
  );
  return { id: batchResult.insertId, batch_number: spec.batch_number, created: true };
}

async function seedJoelOminoExamBatches(options = {}) {
  const institutionId = options.institution_id || await resolveJoelInstitutionId();
  if (!institutionId) return { error: "Joel Omino institution not found" };

  const results = [];
  for (const spec of Object.values(JOEL_OMINO_BATCHES)) {
    results.push(await upsertJoelOminoBatch(institutionId, spec, options.actor_user_id || 1));
  }
  return { institution_id: institutionId, batches: results };
}

module.exports = {
  seedJoelOminoExamBatches,
  resolveJoelInstitutionId,
  upsertJoelOminoBatch
};
