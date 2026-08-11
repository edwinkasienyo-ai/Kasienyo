"use strict";

const { query } = require("../../config/db");

function structureLabel(la = {}) {
  return (
    String(la.structure_label || la.variant_key || la.structure || "").trim() ||
    (la.sub_structure ? `${la.structure || "structured"}:${la.sub_structure}` : la.structure || "")
  );
}

async function deleteBatchScope(dbQuery, batchId) {
  const q = dbQuery || query;
  await q(`DELETE FROM exam_batch_scope WHERE batch_id = ?`, [Number(batchId)]).catch(() => null);
}

async function insertBatchScope(dbQuery, batchId, gradesCatalog = []) {
  const q = dbQuery || query;
  const bId = Number(batchId);
  if (!bId || !Array.isArray(gradesCatalog) || !gradesCatalog.length) return { inserted: 0 };

  await deleteBatchScope(q, bId);
  let inserted = 0;
  for (const row of gradesCatalog) {
    const grade = String(row.grade || "").trim();
    if (!grade) continue;
    for (const la of row.learning_areas || []) {
      if (la.enabled === false) continue;
      const learningArea = String(la.learning_area || la.name || "").trim();
      if (!learningArea) continue;
      await q(
        `INSERT INTO exam_batch_scope (batch_id, grade, learning_area, structure) VALUES (?,?,?,?)`,
        [bId, grade, learningArea, structureLabel(la)]
      );
      inserted += 1;
    }
  }
  return { inserted };
}

async function listBatchScope(dbQuery, batchId, grade = "") {
  const q = dbQuery || query;
  const bId = Number(batchId);
  if (!bId) return [];
  const params = [bId];
  let sql = `SELECT id, batch_id, grade, learning_area, structure FROM exam_batch_scope WHERE batch_id = ?`;
  const gradeLabel = String(grade || "").trim();
  if (gradeLabel && !/^all$/i.test(gradeLabel)) {
    sql += ` AND grade = ?`;
    params.push(gradeLabel);
  }
  sql += ` ORDER BY grade ASC, learning_area ASC`;
  return q(sql, params).catch(() => []);
}

async function listBatchScopeLearningAreas(dbQuery, batchId, grade = "") {
  const rows = await listBatchScope(dbQuery, batchId, grade);
  return [...new Set(rows.map((r) => String(r.learning_area || "").trim()).filter(Boolean))];
}

async function listBatchScopeGrades(dbQuery, batchId) {
  const rows = await listBatchScope(dbQuery, batchId);
  return [...new Set(rows.map((r) => String(r.grade || "").trim()).filter(Boolean))];
}

module.exports = {
  deleteBatchScope,
  insertBatchScope,
  listBatchScope,
  listBatchScopeLearningAreas,
  listBatchScopeGrades,
  structureLabel
};
