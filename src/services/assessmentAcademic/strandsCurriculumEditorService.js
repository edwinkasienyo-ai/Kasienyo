"use strict";

const { query } = require("../../config/db");
const cbcLibrary = require("../../config/cbcLibrary");
const aaCatalog = require("./assessmentAcademicCatalogService");

function normalizeLaKey(value = "") {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function laMatches(a, b) {
  const x = normalizeLaKey(a);
  const y = normalizeLaKey(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (x.includes("pretechnical") || y.includes("pretechnical")) {
    return x.includes("pretechnical") && y.includes("pretechnical");
  }
  if (x.includes("socialstud") || y.includes("socialstud")) {
    return x.includes("socialstud") && y.includes("socialstud");
  }
  return false;
}

function normalizeScopeLabel(value = "") {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\bstudies\b/g, "study")
    .replace(/\bfoundations\b/g, "foundation")
    .replace(/[^a-z0-9. ]+/g, "");
}

function scopeLabelsMatch(left = "", right = "") {
  const a = normalizeScopeLabel(left);
  const b = normalizeScopeLabel(right);
  if (!a || !b) return false;
  if (a === b) return true;
  return a.includes(b) || b.includes(a);
}

function rowMatchesSelectedStrands(rowStrand = "", selectedStrands = []) {
  const list = Array.isArray(selectedStrands) ? selectedStrands : [];
  if (!list.length) return true;
  const rs = String(rowStrand || "").trim();
  if (!rs) return false;
  return list.some((item) => scopeLabelsMatch(item, rs));
}

function rowMatchesSelectedSubStrands(rowSubStrand = "", selectedSubStrands = []) {
  const list = Array.isArray(selectedSubStrands) ? selectedSubStrands : [];
  if (!list.length) return true;
  const rs = String(rowSubStrand || "").trim();
  if (!rs) return true;
  return list.some((item) => scopeLabelsMatch(item, rs));
}

function resolveStrandToLibrary(learningArea, grade, selectedStrand) {
  const name = String(selectedStrand || "").trim();
  if (!name) return "";
  const libStrands = cbcLibrary.getStrandsForLearningArea(learningArea, grade) || [];
  const direct = libStrands.find((s) => scopeLabelsMatch(s, name));
  return direct || name;
}

function resolveSubStrandToLibrary(learningArea, grade, strandName, selectedSub) {
  const name = String(selectedSub || "").trim();
  if (!name) return "";
  const libSubs = cbcLibrary.getSubStrandsForStrand(learningArea, strandName, grade) || [];
  const direct = libSubs.find((s) => scopeLabelsMatch(s, name));
  return direct || name;
}

function groupRowsToStrands(rows = []) {
  const map = new Map();
  for (const row of rows) {
    const strand = String(row.strand || "").trim();
    if (!strand) continue;
    if (!map.has(strand)) {
      map.set(strand, { name: strand, sub_strands: [] });
    }
    const sub = String(row.sub_strand || "").trim();
    if (sub && !map.get(strand).sub_strands.some((s) => s.name === sub)) {
      map.get(strand).sub_strands.push({ name: sub, id: row.id });
    }
  }
  return [...map.values()].map((s, i) => ({
    number: i + 1,
    name: s.name,
    sub_strands: s.sub_strands.map((sub, j) => ({ number: j + 1, name: sub.name, id: sub.id }))
  }));
}

async function getCatalogScope(dbQuery, institutionId) {
  const q = dbQuery || query;
  const instId = Number(institutionId);
  const [planning, batchGen, instMeta] = await Promise.all([
    aaCatalog.getPlanningCatalog(q, instId).catch(() => ({ levels: [] })),
    aaCatalog.getBatchGenerationCatalog(q, instId).catch(() => ({ institution_grades: [] })),
    aaCatalog.getInstitutionMeta(q, instId).catch(() => ({}))
  ]);
  let grades = [...new Set(batchGen.institution_grades || [])];
  if (!grades.length) {
    const levelCode = instMeta.institution_level_code || batchGen.institution_level_code || "CS";
    grades = [...new Set(cbcLibrary.getGradesForInstitutionLevelCode(levelCode) || [])];
  }
  const learningAreasByGrade = {};
  for (const grade of grades) {
    learningAreasByGrade[grade] = await aaCatalog.getLearningAreasForGrade(q, instId, grade).catch(() => []);
  }
  return {
    grades,
    levels: planning.levels || [],
    learning_areas_by_grade: learningAreasByGrade
  };
}

async function loadStrands(dbQuery, institutionId, grade, learningArea) {
  const q = dbQuery || query;
  const instId = Number(institutionId);
  const catalog = await getCatalogScope(q, instId);
  const gradeLabel = String(grade || "").trim();
  const la = String(learningArea || "").trim();
  if (!instId) {
    return {
      grade: gradeLabel,
      learning_area: la,
      strands: [],
      source: "empty",
      allowed_grades: catalog.grades,
      allowed_learning_areas: {}
    };
  }
  if (!gradeLabel) {
    return {
      grade: "",
      learning_area: la,
      strands: [],
      source: "catalog",
      allowed_grades: catalog.grades,
      allowed_learning_areas: catalog.learning_areas_by_grade
    };
  }
  if (!la) {
    return {
      grade: gradeLabel,
      learning_area: "",
      strands: [],
      source: "catalog",
      allowed_grades: catalog.grades,
      allowed_learning_areas: catalog.learning_areas_by_grade[gradeLabel] || []
    };
  }
  const rows = await q(
    `SELECT id, grade, learning_area, strand, sub_strand
     FROM cbc_curriculum_entries
     WHERE institution_id = ? AND grade = ?
     ORDER BY strand ASC, sub_strand ASC, id ASC`,
    [instId, gradeLabel]
  ).catch(() => []);
  const filtered = (rows || []).filter((r) => laMatches(r.learning_area, la));
  let strands = groupRowsToStrands(filtered);
  let source = strands.length ? "database" : "library";
  if (!strands.length) {
    const libStrands = cbcLibrary.getStrandsForLearningArea(la, gradeLabel);
    strands = libStrands.map((name, i) => ({
      number: i + 1,
      name,
      sub_strands: (cbcLibrary.getSubStrandsForStrand(la, name, gradeLabel) || []).map((sub, j) => ({
        number: j + 1,
        name: sub
      }))
    }));
    if (!strands.length) source = "empty";
  }
  return {
    grade: gradeLabel,
    learning_area: la,
    strands,
    source,
    allowed_grades: catalog.grades,
    allowed_learning_areas: catalog.learning_areas_by_grade[gradeLabel] || []
  };
}

async function saveEntry(dbQuery, institutionId, userId, payload = {}) {
  const q = dbQuery || query;
  const instId = Number(institutionId);
  const grade = String(payload.grade || "").trim();
  const learningArea = String(payload.learning_area || "").trim();
  const strand = String(payload.strand || "").trim();
  const subStrand = String(payload.sub_strand || "").trim();

  if (!instId || !grade || !learningArea || !strand || !subStrand) {
    throw new Error("Grade, learning area, strand and sub-strand are required to save.");
  }

  const rows = await q(
    `SELECT id, learning_area, strand, sub_strand
     FROM cbc_curriculum_entries
     WHERE institution_id = ? AND grade = ?`,
    [instId, grade]
  ).catch(() => []);
  const existing = (rows || []).find(
    (row) =>
      laMatches(row.learning_area, learningArea)
      && scopeLabelsMatch(row.strand, strand)
      && scopeLabelsMatch(row.sub_strand, subStrand)
  );

  if (existing?.id) {
    await q(
      `UPDATE cbc_curriculum_entries
       SET strand = ?, sub_strand = ?, learning_area = ?, updated_at = NOW()
       WHERE id = ? AND institution_id = ?`,
      [strand, subStrand, learningArea, existing.id, instId]
    );
    return {
      saved: true,
      updated: true,
      id: existing.id,
      grade,
      learning_area: learningArea,
      strand,
      sub_strand: subStrand,
      message: "Strand/sub-strand updated."
    };
  }

  const result = await q(
    `INSERT INTO cbc_curriculum_entries
     (institution_id, grade, learning_area, strand, sub_strand, created_by_user_id, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      instId,
      grade,
      learningArea,
      strand,
      subStrand,
      Number(userId) || null,
      "Registered via Strands & Sub-strands editor"
    ]
  );
  return {
    saved: true,
    inserted: true,
    id: result.insertId,
    grade,
    learning_area: learningArea,
    strand,
    sub_strand: subStrand,
    message: "Strand/sub-strand registered."
  };
}

async function deleteEntry(dbQuery, institutionId, payload = {}) {
  const q = dbQuery || query;
  const instId = Number(institutionId);
  const grade = String(payload.grade || "").trim();
  const learningArea = String(payload.learning_area || "").trim();
  const strand = String(payload.strand || "").trim();
  const subStrand = String(payload.sub_strand || "").trim();
  if (!instId || !grade || !learningArea || !strand || !subStrand) {
    throw new Error("Grade, learning area, strand and sub-strand are required to delete.");
  }
  const rows = await q(
    `SELECT id, learning_area, strand, sub_strand
     FROM cbc_curriculum_entries
     WHERE institution_id = ? AND grade = ?`,
    [instId, grade]
  ).catch(() => []);
  const match = (rows || []).find(
    (row) =>
      laMatches(row.learning_area, learningArea)
      && scopeLabelsMatch(row.strand, strand)
      && scopeLabelsMatch(row.sub_strand, subStrand)
  );
  if (!match?.id) {
    return { deleted: false, message: "No matching strand/sub-strand row found." };
  }
  await q(`DELETE FROM cbc_curriculum_entries WHERE id = ? AND institution_id = ?`, [match.id, instId]);
  return { deleted: true, id: match.id, message: "Strand/sub-strand deleted." };
}

async function saveStrands(dbQuery, institutionId, userId, payload = {}) {
  const q = dbQuery || query;
  const instId = Number(institutionId);
  const grade = String(payload.grade || "").trim();
  const learningArea = String(payload.learning_area || "").trim();
  const strands = Array.isArray(payload.strands) ? payload.strands : [];
  if (!instId || !grade || !learningArea) {
    throw new Error("Grade and learning area are required.");
  }

  const existing = await q(
    `SELECT id, learning_area FROM cbc_curriculum_entries WHERE institution_id = ? AND grade = ?`,
    [instId, grade]
  ).catch(() => []);
  const deleteIds = (existing || [])
    .filter((r) => laMatches(r.learning_area, learningArea))
    .map((r) => Number(r.id))
    .filter(Boolean);
  for (const id of deleteIds) {
    await q(`DELETE FROM cbc_curriculum_entries WHERE id = ? AND institution_id = ?`, [id, instId]).catch(() => null);
  }

  let inserted = 0;
  for (const strand of strands) {
    const strandName = String(strand.name || "").trim();
    if (!strandName) continue;
    const subs = Array.isArray(strand.sub_strands) ? strand.sub_strands : [];
    const subList = subs.map((s) => String(s.name || "").trim()).filter(Boolean);
    const useSubs = subList.length ? subList : [strandName];
    for (const subName of useSubs) {
      await q(
        `INSERT INTO cbc_curriculum_entries
         (institution_id, grade, learning_area, strand, sub_strand, created_by_user_id, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          instId,
          grade,
          learningArea,
          strandName,
          subName,
          Number(userId) || null,
          "Registered via Strands & Sub-strands editor"
        ]
      );
      inserted += 1;
    }
  }
  return {
    saved: true,
    inserted,
    grade,
    learning_area: learningArea,
    message: `Saved ${inserted} strand/sub-strand row(s).`
  };
}

function learningAreaRequiresStrands(learningArea, gradeLabel = "") {
  const la = normalizeLaKey(learningArea);
  const m = String(gradeLabel || "").match(/grade\s*(\d+)/i);
  const n = m ? Number(m[1]) : 0;
  if (n < 7 || n > 9) return false;
  return la.includes("pretechnical") || la.includes("socialstud");
}

function gradesInLevelCriteria(levelCriteria = {}) {
  const out = [];
  const selected = String(levelCriteria.selected_label || "").trim();
  if (levelCriteria.level_number != null && levelCriteria.base_level != null && levelCriteria.track === "grade") {
    for (let i = Number(levelCriteria.base_level); i <= Number(levelCriteria.level_number); i += 1) {
      out.push(`Grade ${i}`);
    }
    return out.length ? out : selected ? [selected] : [];
  }
  return selected ? [selected] : [];
}

function buildReferenceRowsFromLibrary({
  learningArea,
  levelCriteria,
  selectedStrands = [],
  selectedSubStrands = []
}) {
  const rows = [];
  const grades = gradesInLevelCriteria(levelCriteria);
  for (const grade of grades) {
    const strandNames = selectedStrands.length
      ? selectedStrands.map((s) => resolveStrandToLibrary(learningArea, grade, s))
      : cbcLibrary.getStrandsForLearningArea(learningArea, grade);
    for (const strand of strandNames) {
      const strandName = String(strand || "").trim();
      if (!strandName) continue;
      const libSubs = cbcLibrary.getSubStrandsForStrand(learningArea, strandName, grade) || [];
      let subs = [];
      if (selectedSubStrands.length) {
        subs = selectedSubStrands.map((sub) =>
          resolveSubStrandToLibrary(learningArea, grade, strandName, sub)
        );
        if (!subs.length) subs = [...selectedSubStrands];
      } else {
        subs = libSubs;
      }
      if (!subs.length) subs = [strandName];
      for (const sub of subs) {
        const subName = String(sub || "").trim();
        if (!subName) continue;
        rows.push({
          grade,
          form_name: null,
          learning_area: learningArea,
          strand: strandName,
          sub_strand: subName,
          specific_learning_outcomes: "",
          learning_experiences: "",
          notes: "cbcLibrary fallback"
        });
      }
    }
  }
  return rows;
}

module.exports = {
  normalizeScopeLabel,
  scopeLabelsMatch,
  rowMatchesSelectedStrands,
  rowMatchesSelectedSubStrands,
  getCatalogScope,
  loadStrands,
  saveEntry,
  deleteEntry,
  saveStrands,
  learningAreaRequiresStrands,
  buildReferenceRowsFromLibrary
};
