"use strict";

const {
  getPretechKjseaMcqBankRows,
  getPretechKjseaStructuredBankRows
} = require("../config/pretechKjseaQuestionBank");
const { query } = require("../config/db");

async function ensureExamQuestionBankTable() {
  await query(
    `CREATE TABLE IF NOT EXISTS exam_question_bank (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      grade_or_form VARCHAR(80) NULL,
      learning_area VARCHAR(160) NOT NULL,
      strand VARCHAR(220) NULL,
      sub_strand VARCHAR(220) NULL,
      slo_reference VARCHAR(220) NULL,
      competency_tag VARCHAR(120) NULL,
      bloom_level VARCHAR(60) NULL,
      difficulty VARCHAR(60) NULL,
      question_type VARCHAR(40) NOT NULL DEFAULT 'MCQ',
      stem_text TEXT NOT NULL,
      mcq_json LONGTEXT NULL,
      status VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
      source VARCHAR(80) NULL,
      reviewed_at DATETIME NULL,
      reviewed_by_user_id INT NULL,
      deleted_at DATETIME NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_eqb_inst_area (institution_id, learning_area),
      INDEX idx_eqb_source (source)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  ).catch(() => {});
}

async function stemExists(institutionId, learningArea, stemText) {
  const rows = await query(
    `SELECT id FROM exam_question_bank
     WHERE institution_id = ? AND learning_area = ? AND deleted_at IS NULL
       AND LOWER(TRIM(stem_text)) = LOWER(TRIM(?))
     LIMIT 1`,
    [institutionId, learningArea, stemText]
  );
  return rows.length > 0;
}

async function seedPretechKjseaBankForInstitution(institutionId) {
  const learningArea = "Pre-Technical Studies";
  let inserted = 0;
  const mcqRows = getPretechKjseaMcqBankRows();
  for (const row of mcqRows) {
    if (await stemExists(institutionId, learningArea, row.stem_text)) {
      continue;
    }
    await query(
      `INSERT INTO exam_question_bank
       (institution_id, grade_or_form, learning_area, strand, sub_strand, question_type, stem_text, mcq_json, status, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        institutionId,
        row.grade_or_form,
        row.learning_area,
        row.strand,
        row.sub_strand,
        row.question_type,
        row.stem_text,
        row.mcq_json,
        row.status,
        row.source
      ]
    );
    inserted += 1;
  }
  const structRows = getPretechKjseaStructuredBankRows();
  for (const row of structRows) {
    if (await stemExists(institutionId, learningArea, row.stem_text)) {
      continue;
    }
    await query(
      `INSERT INTO exam_question_bank
       (institution_id, grade_or_form, learning_area, strand, sub_strand, question_type, stem_text, mcq_json, status, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        institutionId,
        row.grade_or_form,
        row.learning_area,
        row.strand,
        row.sub_strand,
        row.question_type,
        row.stem_text,
        null,
        row.status,
        row.source
      ]
    );
    inserted += 1;
  }
  return inserted;
}

async function seedPretechKjseaBankForAllInstitutions() {
  await ensureExamQuestionBankTable();
  const institutions = await query(`SELECT id FROM institutions ORDER BY id ASC`).catch(() => []);
  let total = 0;
  for (const inst of institutions) {
    const id = Number(inst.id || 0);
    if (!id) continue;
    // eslint-disable-next-line no-await-in-loop
    total += await seedPretechKjseaBankForInstitution(id);
  }
  return total;
}

module.exports = {
  seedPretechKjseaBankForAllInstitutions,
  seedPretechKjseaBankForInstitution
};
