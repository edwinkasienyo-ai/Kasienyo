"use strict";

const { JOEL_OMINO_BATCHES } = require("./joelOminoBatchRegistry");
const { JOEL_OMINO_CODE } = require("./institutionMeritReportService");
const { upsertJoelOminoBatch } = require("./joelOminoBatchSeedService");

function jsonStr(v) {
  return JSON.stringify(v);
}

async function resolveJoelInstitutionId(query) {
  const rows = await query(
    `SELECT id FROM institutions WHERE institution_code = ? OR LOWER(institution_name) LIKE '%joel omino%' LIMIT 1`,
    [JOEL_OMINO_CODE]
  );
  return rows[0]?.id ? Number(rows[0].id) : null;
}

async function buildListJsonFromMarks(query, institutionId, spec) {
  const rows = await query(
    `SELECT l.id, l.full_name, l.admission_number, l.grade, l.stream,
            ROUND(AVG(am.percentage),1) mean_pct, SUM(am.marks) total
     FROM learners l
     JOIN academic_marks am ON am.learner_id = l.id AND am.institution_id = l.institution_id
     WHERE l.institution_id = ? AND am.exam_type = ? AND am.term = ?
     GROUP BY l.id ORDER BY mean_pct DESC`,
    [institutionId, spec.exam_type, spec.term]
  );
  if (!rows.length) return null;
  const entries = rows.map((r, i) => ({
    position: i + 1,
    learner_name: r.full_name,
    grade: r.grade,
    stream: r.stream,
    mean: Number(r.mean_pct),
    total: Number(r.total),
    percentage: Number(r.mean_pct),
    cbc_band: r.mean_pct >= 75 ? "EE" : r.mean_pct >= 50 ? "ME" : r.mean_pct >= 25 ? "AE" : "BE"
  }));
  const means = entries.map((e) => e.mean).filter(Boolean);
  const institution_mean = means.length ? Math.round((means.reduce((a, b) => a + b, 0) / means.length) * 10) / 10 : null;
  return { entries, institution_mean, learning_areas: [] };
}

async function syncJoelOminoResultDatabase(query, institutionId, userId = 1) {
  const results = [];
  for (const spec of Object.values(JOEL_OMINO_BATCHES)) {
    if (!spec.has_marks) {
      results.push({ batch_number: spec.batch_number, skipped: true, reason: "pending_marks" });
      continue;
    }
    const listJson = await buildListJsonFromMarks(query, institutionId, spec);
    if (!listJson) {
      results.push({ batch_number: spec.batch_number, skipped: true, reason: "no_marks" });
      continue;
    }
    const batchRow = await query(
      `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
      [institutionId, spec.batch_number]
    );
    let batchId = Number(batchRow[0]?.id || 0);
    if (!batchId) {
      await upsertJoelOminoBatch(institutionId, spec, userId).catch(() => {});
      const again = await query(
        `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
        [institutionId, spec.batch_number]
      );
      batchId = Number(again[0]?.id || 0);
    }
    if (!batchId) {
      results.push({ batch_number: spec.batch_number, skipped: true, reason: "batch_not_registered" });
      continue;
    }
    const means = listJson.entries.map((e) => e.mean).filter(Boolean);
    const classMean = means.length
      ? Math.round((means.reduce((a, b) => a + b, 0) / means.length) * 10) / 10
      : null;
    await query(
      `INSERT INTO exam_result_database
        (institution_id, batch_id, merit_list_id, batch_number, academic_year, term, exam_session, grade,
         learner_count, class_mean, list_json, synced_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE
         batch_number=VALUES(batch_number), learner_count=VALUES(learner_count), class_mean=VALUES(class_mean),
         list_json=VALUES(list_json), synced_by=VALUES(synced_by), synced_at=NOW(), updated_at=NOW()`,
      [
        institutionId,
        batchId,
        0,
        spec.batch_number,
        spec.academic_year,
        spec.term,
        spec.exam_session,
        spec.grade,
        listJson.entries.length,
        classMean,
        jsonStr(listJson),
        userId
      ]
    ).catch((err) => {
      console.warn("[Joel Omino sync]", spec.batch_number, err?.message || err);
    });
    results.push({ batch_number: spec.batch_number, synced: true, learners: listJson.entries.length, class_mean: classMean });
  }
  return { institution_id: institutionId, results };
}

module.exports = {
  resolveJoelInstitutionId,
  syncJoelOminoResultDatabase
};
