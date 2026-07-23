"use strict";

const fs = require("fs/promises");
const path = require("path");

const BANK_ROOT = path.join(process.cwd(), "QuestionBank");
const MCQ_LETTERS = ["A", "B", "C", "D", "E", "F"];

function normalizeRelPath(relPath = "") {
  const cleaned = String(relPath || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .trim();
  if (!cleaned || cleaned.includes("..")) {
    return null;
  }
  const abs = path.resolve(BANK_ROOT, cleaned);
  if (!abs.startsWith(BANK_ROOT)) return null;
  return abs;
}

function resolveQuestionsJsonPath(relPath = "") {
  const abs = normalizeRelPath(relPath);
  if (!abs) return null;
  if (abs.endsWith("questions.json")) return abs;
  return path.join(abs, "questions.json");
}

function autoMcqAnswerFields(item = {}) {
  const options = Array.isArray(item.options) ? item.options : [];
  const correctText = String(item.correct || "").trim();
  let letter = String(item.answer_letter || "").trim().toUpperCase();
  if (!letter && correctText) {
    const idx = options.findIndex((opt) => String(opt || "").trim() === correctText);
    if (idx >= 0 && idx < MCQ_LETTERS.length) {
      letter = MCQ_LETTERS[idx];
    }
  }
  if (!letter && options.length) {
    letter = "A";
    if (!correctText) {
      return { ...item, correct: options[0], answer_letter: letter };
    }
  }
  const idxFromLetter = MCQ_LETTERS.indexOf(letter);
  const correct =
    correctText ||
    (idxFromLetter >= 0 && options[idxFromLetter] ? String(options[idxFromLetter]).trim() : "");
  return {
    ...item,
    correct: correct || item.correct || "",
    answer_letter: letter || item.answer_letter || ""
  };
}

function normalizeSectionA(items = []) {
  return items.map((row, index) =>
    autoMcqAnswerFields({
      ...row,
      number: Number(row.number || 0) > 0 ? Number(row.number) : index + 1
    })
  );
}

function normalizeBundlePayload(payload = {}) {
  const next = { ...payload };
  if (Array.isArray(next.section_a)) {
    next.section_a = normalizeSectionA(next.section_a);
    next.section_a_count = next.section_a.length;
  }
  if (Array.isArray(next.section_b)) {
    next.section_b = next.section_b.map((row, index) => ({
      ...row,
      number: Number(row.number || 0) > 0 ? Number(row.number) : index + 1
    }));
    next.section_b_count = next.section_b.length;
  }
  return next;
}

async function listCatalog() {
  const learningAreas = [];
  try {
    const top = await fs.readdir(BANK_ROOT, { withFileTypes: true });
    for (const entry of top) {
      if (!entry.isDirectory()) continue;
      const areaPath = path.join(BANK_ROOT, entry.name);
      const grades = [];
      const gradeEntries = await fs.readdir(areaPath, { withFileTypes: true });
      for (const gradeEntry of gradeEntries) {
        if (!gradeEntry.isDirectory()) continue;
        const gradePath = path.join(areaPath, gradeEntry.name);
        const strands = await walkStrands(gradePath, `${entry.name}/${gradeEntry.name}`);
        grades.push({
          grade: gradeEntry.name,
          rel_path: `${entry.name}/${gradeEntry.name}`,
          strands
        });
      }
      learningAreas.push({
        learning_area: entry.name,
        rel_path: entry.name,
        grades
      });
    }
  } catch (_) {
    return { learning_areas: [] };
  }
  return { learning_areas: learningAreas, root: "QuestionBank" };
}

async function walkStrands(gradePath, gradeRel) {
  const strands = [];
  const strandDirs = await fs.readdir(gradePath, { withFileTypes: true });
  for (const strandDir of strandDirs) {
    if (!strandDir.isDirectory()) continue;
    const strandPath = path.join(gradePath, strandDir.name);
    const subStrands = [];
    const subDirs = await fs.readdir(strandPath, { withFileTypes: true });
    for (const subDir of subDirs) {
      if (!subDir.isDirectory()) continue;
      const questionsPath = path.join(strandPath, subDir.name, "questions.json");
      try {
        await fs.access(questionsPath);
        subStrands.push({
          sub_strand: subDir.name,
          rel_path: `${gradeRel}/${strandDir.name}/${subDir.name}`,
          questions_file: `${gradeRel}/${strandDir.name}/${subDir.name}/questions.json`
        });
      } catch (_) {
        /* no questions.json */
      }
    }
    strands.push({
      strand: strandDir.name,
      rel_path: `${gradeRel}/${strandDir.name}`,
      sub_strands: subStrands
    });
  }
  return strands;
}

async function readBundle(relPath) {
  const filePath = resolveQuestionsJsonPath(relPath);
  if (!filePath) {
    throw Object.assign(new Error("Invalid question bank path."), { statusCode: 400 });
  }
  const raw = await fs.readFile(filePath, "utf8");
  const parsed = JSON.parse(raw);
  return {
    rel_path: relPath,
    file_path: filePath,
    bundle: normalizeBundlePayload(parsed)
  };
}

async function writeBundle(relPath, payload) {
  const filePath = resolveQuestionsJsonPath(relPath);
  if (!filePath) {
    throw Object.assign(new Error("Invalid question bank path."), { statusCode: 400 });
  }
  const normalized = normalizeBundlePayload(payload);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");
  return {
    rel_path: relPath,
    file_path: filePath,
    bundle: normalized,
    section_a_count: normalized.section_a_count || 0,
    section_b_count: normalized.section_b_count || 0
  };
}

async function upsertFileBundleToInstitution(institutionId, bundle, meta = {}) {
  const { query } = require("../config/db");
  const learningArea = clean(meta.learning_area || bundle.learning_area || "Pre-Technical Studies");
  const gradeOrForm = clean(meta.grade || bundle.grade || null);
  const strand = clean(meta.strand || bundle.strand || null);
  const subStrand = clean(meta.sub_strand || bundle.sub_strand || null);
  let upserted = 0;

  const pushRow = async (stemText, questionType, mcqJson) => {
    const stem = clean(stemText);
    if (!stem) return;
    const existing = await query(
      `SELECT id FROM exam_question_bank
       WHERE institution_id = ? AND learning_area = ? AND deleted_at IS NULL
         AND LOWER(TRIM(stem_text)) = LOWER(TRIM(?))
       LIMIT 1`,
      [institutionId, learningArea, stem]
    );
    if (existing.length) {
      await query(
        `UPDATE exam_question_bank
         SET grade_or_form = ?, strand = ?, sub_strand = ?, question_type = ?, mcq_json = ?,
             status = 'READY', source = 'PLATFORM_FILE', updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [gradeOrForm, strand, subStrand, questionType, mcqJson, existing[0].id]
      );
    } else {
      await query(
        `INSERT INTO exam_question_bank
          (institution_id, grade_or_form, learning_area, strand, sub_strand, question_type, stem_text, mcq_json, status, source)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [
          institutionId,
          gradeOrForm,
          learningArea,
          strand,
          subStrand,
          questionType,
          stem,
          mcqJson,
          "READY",
          "PLATFORM_FILE"
        ]
      );
    }
    upserted += 1;
  };

  for (const item of bundle.section_a || []) {
    const mcq = autoMcqAnswerFields(item);
    const mcqJson = JSON.stringify({
      options: (mcq.options || []).map((text, idx) => ({
        label: MCQ_LETTERS[idx] || String(idx + 1),
        text: String(text || "")
      })),
      answer: mcq.answer_letter || "A",
      correct: mcq.correct || ""
    });
    await pushRow(mcq.stem, "MCQ", mcqJson);
  }
  for (const item of bundle.section_b || []) {
    await pushRow(item.stem || item.prompt || item.question, "STRUCTURED", null);
  }
  return upserted;
}

function clean(value) {
  const text = String(value ?? "").trim();
  return text || null;
}

async function syncFileBundleToAllInstitutions(relPath) {
  const { query } = require("../config/db");
  const { bundle } = await readBundle(relPath);
  const institutions = await query(`SELECT id FROM institutions ORDER BY id ASC`);
  let total = 0;
  for (const row of institutions) {
    const id = Number(row.id || 0);
    if (!id) continue;
    total += await upsertFileBundleToInstitution(id, bundle, {
      learning_area: bundle.learning_area,
      grade: bundle.grade,
      strand: bundle.strand,
      sub_strand: bundle.sub_strand
    });
  }
  return { institutions: institutions.length, rows_upserted: total, rel_path: relPath };
}

module.exports = {
  listCatalog,
  readBundle,
  writeBundle,
  normalizeBundlePayload,
  autoMcqAnswerFields,
  syncFileBundleToAllInstitutions,
  upsertFileBundleToInstitution
};
