"use strict";

const { query } = require("../../config/db");

const STRUCTURE_OPTIONS = [
  { id: "unified", label: "Unified" },
  { id: "pp1", label: "PP1" },
  { id: "pp2", label: "PP2" },
  { id: "pp3", label: "PP3" },
  { id: "section_a", label: "Section A" },
  { id: "section_b", label: "Section B" },
  { id: "section_c", label: "Section C" },
  { id: "paper_1", label: "Paper 1" },
  { id: "paper_2", label: "Paper 2" },
  { id: "paper_3", label: "Paper 3" }
];

const UNIFIED_SOURCE_STRUCTURES = ["section_a", "section_b", "pp1", "pp2", "paper_1", "paper_2"];

function structureTag(structures = []) {
  return (Array.isArray(structures) ? structures : [])
    .map((s) => String(s || "").trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .join("|");
}

function parseQuestionsText(raw = "") {
  const text = String(raw || "");
  if (!text.trim()) return [];
  const chunks = text
    .split(/\n\s*(?=\d+[\.)]\s+)/)
    .map((part) => part.replace(/^\d+[\.)]\s*/, "").trim())
    .filter(Boolean);
  if (chunks.length > 1) return chunks;
  return text
    .split(/\n\s*\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 3);
}

async function fetchStemsForTag(q, instId, grade, learningArea, strand, subStrand, tag) {
  if (!tag) return [];
  const rows = await q(
    `SELECT stem_text FROM exam_question_bank
     WHERE institution_id = ? AND deleted_at IS NULL
       AND grade_or_form = ? AND learning_area = ?
       AND IFNULL(strand, '') = IFNULL(?, '')
       AND IFNULL(sub_strand, '') = IFNULL(?, '')
       AND competency_tag = ?
     ORDER BY id ASC LIMIT 500`,
    [instId, grade, learningArea, strand || null, subStrand || null, tag.toUpperCase()]
  ).catch(() => []);
  return (rows || []).map((row) => String(row.stem_text || "").trim()).filter(Boolean);
}

async function loadPack(dbQuery, institutionId, payload = {}) {
  const q = dbQuery || query;
  const instId = Number(institutionId);
  const grade = String(payload.grade || payload.grade_or_form || "").trim();
  const learningArea = String(payload.learning_area || "").trim();
  const strand = String(payload.strand || "").trim();
  const subStrand = String(payload.sub_strand || "").trim();
  const structures = Array.isArray(payload.structures) ? payload.structures : [];
  const tag = structureTag(structures);
  if (!instId || !grade || !learningArea) {
    return { questions_text: "", count: 0, structures: [] };
  }

  let stems = await fetchStemsForTag(q, instId, grade, learningArea, strand, subStrand, tag);

  if (structures.includes("unified") && !stems.length) {
    const merged = [];
    for (const src of UNIFIED_SOURCE_STRUCTURES) {
      const srcTag = structureTag([src]);
      const part = await fetchStemsForTag(q, instId, grade, learningArea, strand, subStrand, srcTag);
      merged.push(...part);
    }
    stems = [...new Set(merged)];
  } else if (structures.includes("unified") && stems.length) {
    const merged = [...stems];
    for (const src of UNIFIED_SOURCE_STRUCTURES) {
      const srcTag = structureTag([src]);
      if (srcTag.toUpperCase() === tag.toUpperCase()) continue;
      const part = await fetchStemsForTag(q, instId, grade, learningArea, strand, subStrand, srcTag);
      merged.push(...part);
    }
    stems = [...new Set(merged)];
  }

  return {
    questions_text: stems.join("\n\n"),
    count: stems.length,
    structures,
    structure_tag: tag,
    items: stems
  };
}

async function savePack(dbQuery, institutionId, userId, payload = {}) {
  const q = dbQuery || query;
  const instId = Number(institutionId);
  const grade = String(payload.grade || payload.grade_or_form || "").trim();
  const learningArea = String(payload.learning_area || "").trim();
  const strand = String(payload.strand || "").trim();
  const subStrand = String(payload.sub_strand || "").trim();
  const structures = Array.isArray(payload.structures) ? payload.structures : [];
  const questionsText = String(payload.questions_text || payload.questions || "");
  const tag = structureTag(structures);

  if (!instId || !grade || !learningArea) throw new Error("Grade and learning area are required.");
  if (!strand || !subStrand) throw new Error("Strand and sub-strand are required.");
  if (!structures.length) throw new Error("Select at least one exam structure.");
  if (!questionsText.trim()) throw new Error("Paste or type at least one question.");

  const stems = parseQuestionsText(questionsText);
  if (!stems.length) throw new Error("Could not parse any questions from the text provided.");

  await q(
    `UPDATE exam_question_bank
     SET deleted_at = NOW(), is_deleted = 1
     WHERE institution_id = ? AND deleted_at IS NULL
       AND grade_or_form = ? AND learning_area = ?
       AND IFNULL(strand, '') = IFNULL(?, '')
       AND IFNULL(sub_strand, '') = IFNULL(?, '')
       AND competency_tag = ?`,
    [instId, grade, learningArea, strand, subStrand, tag.toUpperCase()]
  ).catch(() => null);

  let inserted = 0;
  for (const stem of stems) {
    await q(
      `INSERT INTO exam_question_bank
       (institution_id, grade_or_form, learning_area, strand, sub_strand,
        competency_tag, question_type, stem_text, status, source, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, 'STRUCTURED', ?, 'APPROVED', 'AA_QUESTION_BANK', ?)`,
      [
        instId,
        grade,
        learningArea,
        strand,
        subStrand,
        tag.toUpperCase(),
        stem.slice(0, 62000),
        String(Number(userId) || "") || null
      ]
    );
    inserted += 1;
  }

  return {
    saved: true,
    inserted,
    grade,
    learning_area: learningArea,
    strand,
    sub_strand: subStrand,
    structures,
    structure_tag: tag,
    message: `Saved ${inserted} question(s).`
  };
}

async function listDatabase(dbQuery, institutionId, payload = {}) {
  const q = dbQuery || query;
  const instId = Number(institutionId);
  const grade = String(payload.grade || "").trim();
  const learningArea = String(payload.learning_area || "").trim();
  if (!instId) return { packs: [] };

  let sql = `SELECT grade_or_form AS grade, learning_area, strand, sub_strand, competency_tag,
                    COUNT(*) AS question_count, MIN(id) AS first_id, MAX(updated_at) AS updated_at
             FROM exam_question_bank
             WHERE institution_id = ? AND deleted_at IS NULL AND source = 'AA_QUESTION_BANK'`;
  const params = [instId];
  if (grade) {
    sql += ` AND grade_or_form = ?`;
    params.push(grade);
  }
  if (learningArea) {
    sql += ` AND learning_area = ?`;
    params.push(learningArea);
  }
  sql += ` GROUP BY grade_or_form, learning_area, strand, sub_strand, competency_tag
           ORDER BY grade_or_form, learning_area, strand, sub_strand LIMIT 800`;
  const rows = await q(sql, params).catch(() => []);
  return {
    packs: (rows || []).map((row) => ({
      grade: row.grade,
      learning_area: row.learning_area,
      strand: row.strand || "",
      sub_strand: row.sub_strand || "",
      structure_tag: row.competency_tag || "",
      structures: String(row.competency_tag || "")
        .toLowerCase()
        .split("|")
        .filter(Boolean),
      question_count: Number(row.question_count || 0),
      updated_at: row.updated_at
    }))
  };
}

async function deletePack(dbQuery, institutionId, payload = {}) {
  const q = dbQuery || query;
  const instId = Number(institutionId);
  const grade = String(payload.grade || "").trim();
  const learningArea = String(payload.learning_area || "").trim();
  const strand = String(payload.strand || "").trim();
  const subStrand = String(payload.sub_strand || "").trim();
  const tag = structureTag(payload.structures || []);
  if (!instId || !grade || !learningArea || !tag) {
    throw new Error("Grade, learning area and structure selection are required.");
  }
  const result = await q(
    `UPDATE exam_question_bank
     SET deleted_at = NOW(), is_deleted = 1
     WHERE institution_id = ? AND deleted_at IS NULL
       AND grade_or_form = ? AND learning_area = ?
       AND IFNULL(strand, '') = IFNULL(?, '')
       AND IFNULL(sub_strand, '') = IFNULL(?, '')
       AND competency_tag = ?`,
    [instId, grade, learningArea, strand || null, subStrand || null, tag.toUpperCase()]
  ).catch(() => ({ affectedRows: 0 }));
  return {
    deleted: Number(result.affectedRows || 0) > 0,
    message: Number(result.affectedRows || 0) > 0 ? "Question pack deleted." : "No matching pack found."
  };
}

module.exports = {
  STRUCTURE_OPTIONS,
  structureTag,
  parseQuestionsText,
  loadPack,
  savePack,
  listDatabase,
  deletePack
};
