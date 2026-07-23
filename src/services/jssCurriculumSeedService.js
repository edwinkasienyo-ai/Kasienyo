const { query } = require("../config/db");
const { getJuniorSecondaryCoreSeedRows } = require("../config/cbcLibrary");

function cleanValue(value) {
  return String(value ?? "").trim();
}

function cleanOptionalValue(value) {
  const v = cleanValue(value);
  return v || null;
}

function rowKey(row) {
  return [
    cleanValue(row.grade).toLowerCase(),
    cleanValue(row.learning_area).toLowerCase(),
    cleanValue(row.strand).toLowerCase(),
    cleanValue(row.sub_strand).toLowerCase()
  ].join("::");
}

/**
 * Ensures Grade 7–9 Pre-Technical Studies + Social Studies strands exist for an institution.
 * Inserts only missing rows (safe to call on every curriculum-context load).
 */
async function seedJssCoreCurriculumForInstitution(institutionId, { userId = null, sourceLabel = "PHOTO_JSS_CORE" } = {}) {
  const scopedId = Number(institutionId || 0);
  if (!scopedId) return { insertedMappings: 0, insertedCurriculumEntries: 0, skipped: true };

  const seedRows = getJuniorSecondaryCoreSeedRows();
  const existingMappings = await query(
    `SELECT learning_area, strand, sub_strand, COALESCE(grade, '') AS grade
     FROM cbc_structure_mappings
     WHERE institution_id = ? AND source_label = ?`,
    [scopedId, sourceLabel]
  ).catch(() => []);
  const existingCurriculum = await query(
    `SELECT learning_area, strand, sub_strand, COALESCE(grade, '') AS grade
     FROM cbc_curriculum_entries
     WHERE institution_id = ?`,
    [scopedId]
  ).catch(() => []);

  const mappingKeys = new Set(existingMappings.map(rowKey));
  const curriculumKeys = new Set(existingCurriculum.map(rowKey));

  let insertedMappings = 0;
  let insertedCurriculumEntries = 0;

  for (const row of seedRows) {
    const key = rowKey(row);
    if (!mappingKeys.has(key)) {
      await query(
        `INSERT INTO cbc_structure_mappings
          (institution_id, learning_area, strand, sub_strand, notes, grade, form_name, source_label, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          scopedId,
          row.learning_area,
          row.strand,
          row.sub_strand,
          cleanOptionalValue(row.notes),
          cleanOptionalValue(row.grade),
          null,
          sourceLabel,
          userId
        ]
      );
      insertedMappings += 1;
      mappingKeys.add(key);
    }

    if (!curriculumKeys.has(key)) {
      await query(
        `INSERT INTO cbc_curriculum_entries
          (institution_id, grade, form_name, learning_area, strand, sub_strand, specific_learning_outcomes,
           suggested_assessment_rubric, learning_experiences, notes, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          scopedId,
          cleanOptionalValue(row.grade),
          null,
          row.learning_area,
          row.strand,
          row.sub_strand,
          cleanOptionalValue(row.sub_strand_description || row.specific_learning_outcomes),
          cleanOptionalValue(row.strand_description),
          cleanOptionalValue(row.learning_experiences),
          cleanOptionalValue(row.notes),
          userId
        ]
      );
      insertedCurriculumEntries += 1;
      curriculumKeys.add(key);
    }
  }

  return {
    insertedMappings,
    insertedCurriculumEntries,
    skipped: insertedMappings === 0 && insertedCurriculumEntries === 0
  };
}

module.exports = { seedJssCoreCurriculumForInstitution };
