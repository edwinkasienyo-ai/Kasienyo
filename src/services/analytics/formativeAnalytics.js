"use strict";

const { query } = require("../../config/db");
const cacheService = require("../cacheService");

const CACHE_NS = "formative-analytics";
const CACHE_TTL = 90;

async function ensureFormativeTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS formative_assessments (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      institution_id INT UNSIGNED NOT NULL,
      learner_id BIGINT UNSIGNED NOT NULL,
      learning_area_id INT UNSIGNED NOT NULL DEFAULT 0,
      learning_area VARCHAR(120) NULL,
      assessment_type ENUM(
        'daily','baseline','headstart','class_exercise','assignment',
        'homework','project','practical','oral','observation',
        'portfolio','performance_task','cat','weekly'
      ) NOT NULL,
      term VARCHAR(20) NOT NULL,
      academic_year VARCHAR(20) NOT NULL,
      score DECIMAL(5,2) NULL,
      max_score DECIMAL(5,2) NOT NULL DEFAULT 100,
      competency_level ENUM('BE','AE','ME','EE') NULL,
      teacher_remark TEXT NULL,
      recorded_by BIGINT UNSIGNED NOT NULL DEFAULT 0,
      recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_fa_learner_term (institution_id, learner_id, term, academic_year),
      KEY idx_fa_learning_area (institution_id, learning_area_id, term),
      KEY idx_fa_inst_type (institution_id, assessment_type, term)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {});
}

async function getInstitutionLearningAreas(institutionId) {
  const rows = await query(
    `SELECT DISTINCT learning_area AS name, learning_area_id AS id
     FROM continuous_assessments
     WHERE institution_id = ?
     UNION
     SELECT DISTINCT subject AS name, 0 AS id
     FROM academic_marks
     WHERE institution_id = ? AND subject IS NOT NULL AND subject <> ''
     LIMIT 200`,
    [institutionId, institutionId]
  ).catch(() => []);
  return rows.map((r, i) => ({
    id: Number(r.id || 0) || i + 1,
    name: r.name || `Learning Area ${i + 1}`
  }));
}

async function getLearnerFormativeProfile(dbQuery, { institutionId, learnerId, term, academicYear }) {
  await ensureFormativeTable();
  const q = dbQuery || query;
  const cacheKey = { institutionId, learnerId, term, academicYear, v: "v1" };
  const { value } = await cacheService.getOrSet(CACHE_NS, cacheKey, CACHE_TTL, async () => {
    const rows = await q(
      `SELECT learning_area_id, learning_area, assessment_type,
              AVG(score / NULLIF(max_score, 0) * 100) AS avg_pct,
              COUNT(*) AS assessment_count,
              MAX(recorded_at) AS last_recorded
       FROM formative_assessments
       WHERE institution_id = ? AND learner_id = ? AND term = ? AND academic_year = ?
       GROUP BY learning_area_id, learning_area, assessment_type`,
      [institutionId, learnerId, term, academicYear]
    ).catch(() => []);

    const byLearningArea = {};
    for (const row of rows) {
      const laKey = String(row.learning_area_id || row.learning_area || "0");
      if (!byLearningArea[laKey]) {
        byLearningArea[laKey] = {
          learning_area_id: row.learning_area_id,
          learning_area: row.learning_area,
          types: {},
          overallAvg: null
        };
      }
      byLearningArea[laKey].types[row.assessment_type] = {
        avgPct: Math.round(Number(row.avg_pct || 0) * 10) / 10,
        count: Number(row.assessment_count || 0),
        lastRecorded: row.last_recorded
      };
    }

    for (const laId of Object.keys(byLearningArea)) {
      const typeAvgs = Object.values(byLearningArea[laId].types).map((t) => t.avgPct);
      byLearningArea[laId].overallAvg = typeAvgs.length
        ? Math.round((typeAvgs.reduce((a, b) => a + b, 0) / typeAvgs.length) * 10) / 10
        : null;
    }

    const allLearningAreas = await getInstitutionLearningAreas(institutionId);
    const covered = new Set(Object.values(byLearningArea).map((la) => la.learning_area || la.learning_area_id));
    const missing = allLearningAreas.filter((la) => !covered.has(la.name) && !covered.has(String(la.id)));

    return { byLearningArea, missing, learnerId };
  });
  return value;
}

async function invalidateLearnerFormativeCache(institutionId, learnerId) {
  await cacheService.delPrefix(`${CACHE_NS}`);
}

async function recordFormativeAssessment(payload, user = {}) {
  await ensureFormativeTable();
  const institutionId = Number(payload.institution_id || user.institution_id || 0);
  const learnerId = Number(payload.learner_id || 0);
  if (!institutionId || !learnerId) throw new Error("institution_id and learner_id are required.");

  const result = await query(
    `INSERT INTO formative_assessments
     (institution_id, learner_id, learning_area_id, learning_area, assessment_type,
      term, academic_year, score, max_score, competency_level, teacher_remark, recorded_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      institutionId,
      learnerId,
      Number(payload.learning_area_id || 0),
      String(payload.learning_area || "").trim() || null,
      String(payload.assessment_type || "class_exercise"),
      String(payload.term || "Term One"),
      String(payload.academic_year || new Date().getFullYear()),
      payload.score == null ? null : Number(payload.score),
      Number(payload.max_score || 100),
      payload.competency_level || null,
      payload.teacher_remark || null,
      Number(user.id || payload.recorded_by || 0)
    ]
  );
  await invalidateLearnerFormativeCache(institutionId, learnerId);
  return { id: Number(result.insertId), success: true };
}

module.exports = {
  ensureFormativeTable,
  getLearnerFormativeProfile,
  recordFormativeAssessment,
  invalidateLearnerFormativeCache
};
