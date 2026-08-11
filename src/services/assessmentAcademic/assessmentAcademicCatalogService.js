"use strict";

/**
 * Assessment & Academic catalog — SAME sources as legacy imis-exam-workflow-pipeline.js
 * (buildAcademicYears, EXAM_SESSION_PRESETS, resolveGrades via getCurriculumContext, COMPREHENSIVE_SCHOOL_LAS)
 */
const cbcLibrary = require("../../config/cbcLibrary");
const examWorkflow = require("../examWorkflowPipelineService");

function scopeCatalogSvc() {
  return require("./scopeCatalogService");
}

/** Legacy imis-exam-workflow-pipeline.js L213 */
const EXAM_SESSION_PRESETS = Object.freeze([
  "Head Start",
  "CAT 1",
  "CAT 2",
  "Mid Term",
  "End of Term Summative",
  "Mock Examination",
  "Joint Exam",
  "KNEC Assessment",
  "Inter Schools",
  "Inter County"
]);

/** Legacy renderManualBatchSection terms */
const TERMS = Object.freeze(["Term 1", "Term 2", "Term 3"]);

/** Legacy COMPREHENSIVE_SCHOOL_LAS — Joel/comprehensive institutions */
const COMPREHENSIVE_SCHOOL_LAS = Object.freeze({
  "pre-primary": Object.freeze([
    "Language Activities (Indigenous Language)",
    "Mathematical Activities",
    "Environmental Activities",
    "Psychomotor and Creative Activities",
    "Religious Education Activities"
  ]),
  "lower-primary": Object.freeze([
    "English Activities",
    "Kiswahili",
    "Mathematics",
    "Religious Education",
    "Creative Activities",
    "Environmental Activities",
    "Integrated Learning Activities"
  ]),
  "upper-primary": Object.freeze([
    "Mathematics",
    "English",
    "Kiswahili",
    "Religious Education",
    "Agriculture",
    "Creative Arts",
    "Science & Technology",
    "Social Studies"
  ]),
  "junior-secondary": Object.freeze([
    "English",
    "Kiswahili",
    "Mathematics",
    "Agriculture",
    "Religious Education",
    "Creative Arts",
    "Integrated Science",
    "Pre-Technical Studies",
    "Social Studies"
  ])
});

function buildAcademicYears(startYear = 2017, endYear = 2069) {
  const years = [];
  for (let y = startYear; y <= endYear; y += 1) {
    years.push(`${y}/${y + 1}`);
  }
  return years;
}

function joelGradeNum(grade) {
  const m = String(grade || "").match(/Grade\s*(\d+)/i);
  return m ? Number(m[1]) : 0;
}

function comprehensiveGradeBand(grade) {
  const raw = String(grade || "").trim().toLowerCase();
  if (!raw || /^all$/i.test(raw)) return "";
  if (/^pp\s*1$|^pp\s*2$|^pp1$|^pp2$|play\s*-?\s*group|pre\s*-?\s*primary/.test(raw)) return "pre-primary";
  const n = joelGradeNum(grade);
  if (n >= 1 && n <= 3) return "lower-primary";
  if (n >= 4 && n <= 6) return "upper-primary";
  if (n >= 7 && n <= 9) return "junior-secondary";
  return "";
}

function comprehensiveGradeLearningAreas(grade) {
  const band = comprehensiveGradeBand(grade);
  if (!band) return [];
  return [...(COMPREHENSIVE_SCHOOL_LAS[band] || [])];
}

async function getInstitutionMeta(dbQuery, institutionId) {
  const q = dbQuery;
  const rows = await q(
    `SELECT id, institution_level, category, category_code, institution_code, institution_name
     FROM institutions WHERE id = ? LIMIT 1`,
    [Number(institutionId)]
  ).catch(() => []);
  const row = rows[0] || {};
  const levelRaw = row.institution_level || row.category_code || row.category || "";
  const levelCode = cbcLibrary.normalizeInstitutionLevelCode(levelRaw, row.category);
  const name = String(row.institution_name || "").toLowerCase();
  const code = String(row.institution_code || "").trim();
  const isComprehensive = levelCode === "CS" || levelCode === "PJ" || /\/CS\//i.test(code);
  const isJoel = code === "042/CS/001" || name.includes("joel omino") || Number(institutionId) === 3;
  return {
    institution_id: Number(institutionId),
    institution_level_code: levelCode || (isJoel ? "CS" : ""),
    institution_code: code,
    institution_name: row.institution_name || "",
    is_comprehensive: isComprehensive || isJoel,
    is_joel_omino: isJoel,
    use_comprehensive_las: isComprehensive || isJoel
  };
}

async function getWorkflowContext(dbQuery, institutionId, grade = "All", filters = {}) {
  return examWorkflow.getCurriculumContext(dbQuery, institutionId, grade, {
    all_grades: "1",
    auto_sync: false,
    ...filters
  });
}

function institutionGradesFromContext(ctx, levelCode) {
  const fromLadder = cbcLibrary.getGradesForInstitutionLevelCode(levelCode) || [];
  if (fromLadder.length) return fromLadder;
  const fromCtx = (ctx?.allowed_grades || []).filter((g) => g && !/^all$/i.test(String(g)));
  return fromCtx.length ? fromCtx : [];
}

function gradePickerOrder(institutionGrades) {
  const prePrimary = new Set(["play group", "pp1", "pp2"]);
  const notPre = (g) => !prePrimary.has(String(g || "").trim().toLowerCase());
  const reversed = [...institutionGrades].reverse().filter(notPre);
  return reversed.length ? reversed : institutionGrades.filter(notPre);
}

async function getBatchGenerationCatalog(dbQuery, institutionId) {
  const inst = await getInstitutionMeta(dbQuery, institutionId);
  const ctx = await getWorkflowContext(dbQuery, institutionId, "All");
  const levelCode = inst.institution_level_code || "CS";
  const institutionGrades = institutionGradesFromContext(ctx, levelCode);
  const dbSessions = (ctx.sessions || []).map((s) => s.examination_name || s.session_name).filter(Boolean);
  const exam_sessions = [...new Set([...EXAM_SESSION_PRESETS, ...dbSessions])];
  const academic_years = buildAcademicYears(2017, 2069);
  const now = new Date();
  const defaultYear = `${now.getFullYear()}/${now.getFullYear() + 1}`;
  return {
    source: "legacy_parity: buildAcademicYears(2017,2069) + TERMS + EXAM_SESSION_PRESETS + getCurriculumContext(all_grades)",
    academic_years,
    terms: [...TERMS],
    exam_sessions,
    grades: ["All", "__selected__", ...institutionGrades],
    grade_picker_grades: gradePickerOrder(institutionGrades),
    institution_grades: institutionGrades,
    institution_level_code: inst.institution_level_code,
    is_comprehensive: inst.is_comprehensive,
    defaults: {
      academic_year: academic_years.includes(defaultYear) ? defaultYear : academic_years[academic_years.length - 1] || "2026/2027",
      term: "Term 2",
      exam_session: exam_sessions.includes("End of Term Summative") ? "End of Term Summative" : exam_sessions[0] || "End Term 2",
      assessment_type: "ET"
    },
    db_session_count: dbSessions.length
  };
}

async function getLearningAreasForGrade(dbQuery, institutionId, grade) {
  const inst = await getInstitutionMeta(dbQuery, institutionId);
  const gradeLabel = String(grade || "").trim();
  if (!gradeLabel || /^all$/i.test(gradeLabel)) {
    return { grade: gradeLabel, learning_areas: [], source: "grade required" };
  }
  if (inst.use_comprehensive_las) {
    const comp = comprehensiveGradeLearningAreas(gradeLabel);
    if (comp.length) {
      return {
        grade: gradeLabel,
        learning_areas: comp,
        source: "legacy COMPREHENSIVE_SCHOOL_LAS via comprehensiveGradeBand",
        count: comp.length
      };
    }
  }
  const ctx = await examWorkflow.getCurriculumContext(dbQuery, institutionId, gradeLabel, { auto_sync: false });
  const fromCtx = (ctx.learning_areas || [])
    .map((la) => (typeof la === "string" ? la : la.learning_area))
    .filter(Boolean);
  if (fromCtx.length) {
    return {
      grade: gradeLabel,
      learning_areas: [...new Set(fromCtx)],
      source: "examWorkflow.getCurriculumContext learning_areas",
      count: fromCtx.length
    };
  }
  const fromCbc = cbcLibrary.getLearningAreasForGrade(gradeLabel) || [];
  return {
    grade: gradeLabel,
    learning_areas: fromCbc,
    source: "cbcLibrary.getLearningAreasForGrade",
    count: fromCbc.length
  };
}

async function getStreamsForGrade(dbQuery, institutionId, grade, batchId = 0) {
  const gradeLabel = String(grade || "").trim();
  let streams = [];
  if (batchId) {
    streams = (await scopeCatalogSvc().listStreamsForBatchGrade(dbQuery, institutionId, batchId, gradeLabel)).map(
      (s) => s.stream
    );
  }
  if (!streams.length) {
    streams = await examWorkflow.listStreamsForGrade(dbQuery, institutionId, gradeLabel).catch(() => []);
  }
  return {
    grade: gradeLabel,
    batch_id: batchId || null,
    streams: [...new Set(streams.filter(Boolean))],
    source: batchId ? "exam_candidate_registrations + listStreamsForGrade fallback" : "examWorkflow.listStreamsForGrade"
  };
}

async function getPlanningCatalog(dbQuery, institutionId) {
  const { CBC_LEVELS } = require("../../config/constants");
  const [batchGen, inst, ctx] = await Promise.all([
    getBatchGenerationCatalog(dbQuery, institutionId),
    getInstitutionMeta(dbQuery, institutionId),
    getWorkflowContext(dbQuery, institutionId, "All")
  ]);
  const levelKeys = cbcLibrary.getCbcLevelKeysForInstitutionLevelCode(inst.institution_level_code) || [];
  const levels = (CBC_LEVELS || [])
    .filter((level) => !levelKeys.length || levelKeys.includes(level.key))
    .map((level) => ({
      key: level.key,
      label: level.label,
      grades: level.grades || [],
      learning_areas: (level.learningAreas || []).slice().sort()
    }));
  return {
    ...batchGen,
    levels,
    curriculum_entries: (ctx.learning_areas || []).length,
    source_planning: "batch-generation catalog + CBC_LEVELS filtered by institution level + ctx learning_areas count"
  };
}

async function getExamGenerationCatalog(dbQuery, institutionId) {
  const [batchGen, inst] = await Promise.all([
    getBatchGenerationCatalog(dbQuery, institutionId),
    getInstitutionMeta(dbQuery, institutionId)
  ]);
  const ctx = await getWorkflowContext(dbQuery, institutionId, "All");
  const sessions = (ctx.sessions || []).map((s) => ({
    id: s.id,
    examination_name: s.examination_name || s.session_name,
    academic_year: s.academic_year,
    term: s.term,
    status: s.status,
    grades: s.grades || batchGen.institution_grades
  }));
  return {
    exam_sessions: sessions,
    grades: batchGen.institution_grades,
    academic_years: batchGen.academic_years,
    terms: batchGen.terms,
    institution_level_code: inst.institution_level_code,
    source: "getCurriculumContext.sessions + institution grades ladder"
  };
}

function v(key, label, structure, sub_structure, autoSum = false) {
  return { key, label, structure, sub_structure, auto_sum: autoSum };
}

function upperPrimaryGenericVariants(la) {
  return [
    v("unified", `${la} (Unified / Total)`, "unified", ""),
    v("pp12_tot", `${la} — PP1 + PP2 (Total auto-calculated)`, "multi_section", "pp12", true),
    v("sec_ab_tot", `${la} — Section A + Section B (Total auto-calculated)`, "structured", "ab", true)
  ];
}

function upperPrimaryEngVariants(la) {
  return [
    v("unified", `${la} (Unified / Total)`, "unified", ""),
    v("grm_comp_tot", `${la} — Grammar + Composition (Total auto-calculated)`, "structured", "grm_comp", true),
    v("pp12_tot", `${la} — PP1 + PP2 (Total auto-calculated)`, "multi_section", "pp12", true),
    v("sec_ab_tot", `${la} — Section A + Section B (Total auto-calculated)`, "structured", "ab", true)
  ];
}

function upperPrimaryKisVariants(la) {
  return [
    v("unified", `${la} (Unified / Total)`, "unified", ""),
    v("lug_insha_jumla", `${la} — Lugha + Insha (Jumla auto-calculated)`, "structured", "lug_insha", true),
    v("pp12_tot", `${la} — PP1 + PP2 (Jumla auto-calculated)`, "multi_section", "pp12", true),
    v("sec_ab_tot", `${la} — Section A + Section B (Jumla auto-calculated)`, "structured", "ab", true)
  ];
}

function upperPrimaryVariants(la) {
  if (/^english$/i.test(la)) return upperPrimaryEngVariants(la);
  if (/^kiswahili$/i.test(la)) return upperPrimaryKisVariants(la);
  return upperPrimaryGenericVariants(la);
}

function juniorSecondaryEngVariants(la) {
  return [
    v("unified", `${la} (Unified / Total)`, "unified", ""),
    v("grm_comp_tot", `${la} — Grammar + Composition (Total auto-calculated)`, "structured", "grm_comp", true),
    v("pp12_tot", `${la} — PP1 + PP2 (Total auto-calculated)`, "multi_section", "pp12", true),
    v("sec_ab_tot", `${la} — Section A + Section B (Total auto-calculated)`, "structured", "ab", true),
    v("pp123_tot", `${la} — PP1 + PP2 + PP3 (Total auto-calculated)`, "multi_section", "pp123", true),
    v("sec_abc_tot", `${la} — Section A + B + C (Total auto-calculated)`, "structured", "abc", true)
  ];
}

function juniorSecondaryKisVariants(la) {
  return [
    v("unified", `${la} (Unified / Total)`, "unified", ""),
    v("lug_insha_jumla", `${la} — Lugha + Insha (Jumla auto-calculated)`, "structured", "lug_insha", true),
    v("pp12_tot", `${la} — PP1 + PP2 (Jumla auto-calculated)`, "multi_section", "pp12", true),
    v("sec_ab_tot", `${la} — Section A + Section B (Jumla auto-calculated)`, "structured", "ab", true),
    v("pp123_tot", `${la} — PP1 + PP2 + PP3 (Jumla auto-calculated)`, "multi_section", "pp123", true),
    v("sec_abc_tot", `${la} — Section A + B + C (Jumla auto-calculated)`, "structured", "abc", true)
  ];
}

function juniorSecondaryGenericVariants(la) {
  return [
    v("unified", `${la} (Unified / Total)`, "unified", ""),
    v("pp12_tot", `${la} — PP1 + PP2 (Total auto-calculated)`, "multi_section", "pp12", true),
    v("sec_ab_tot", `${la} — Section A + Section B (Total auto-calculated)`, "structured", "ab", true),
    v("pp123_tot", `${la} — PP1 + PP2 + PP3 (Total auto-calculated)`, "multi_section", "pp123", true),
    v("sec_abc_tot", `${la} — Section A + B + C (Total auto-calculated)`, "structured", "abc", true)
  ];
}

function lowerPrimaryEngVariants(la) {
  return [
    v("unified", `${la} (Unified / Total)`, "unified", ""),
    v("grm_read_tot", `${la} — Grammar + Reading (Total auto-calculated)`, "structured", "grm_read", true)
  ];
}

function lowerPrimaryKisVariants(la) {
  return [
    v("unified", `${la} (Unified / Total)`, "unified", ""),
    v("lug_kus_jumla", `${la} — Lugha + Kusoma (Jumla auto-calculated)`, "structured", "lug_kus", true)
  ];
}

function getStructureVariantsForLa(grade, learningArea) {
  const la = String(learningArea || "").trim();
  const band = comprehensiveGradeBand(grade);
  const isEnglishActivities = /english activities|^english$/i.test(la);
  const isKiswahili = /^kiswahili$/i.test(la);
  if (band === "pre-primary") {
    if (isEnglishActivities || /english|language activities/i.test(la)) return lowerPrimaryEngVariants(la);
    if (isKiswahili) return lowerPrimaryKisVariants(la);
    return [v("unified", `${la} (Unified / Total)`, "unified", "")];
  }
  if (band === "lower-primary") {
    if (isEnglishActivities) return lowerPrimaryEngVariants(la);
    if (isKiswahili) return lowerPrimaryKisVariants(la);
    return [v("unified", `${la} (Unified / Total)`, "unified", "")];
  }
  if (band === "upper-primary") {
    return upperPrimaryVariants(la);
  }
  if (band === "junior-secondary") {
    if (/^english$/i.test(la)) return juniorSecondaryEngVariants(la);
    if (isKiswahili) return juniorSecondaryKisVariants(la);
    return juniorSecondaryGenericVariants(la);
  }
  return [
    v("unified", `${la} (Unified / Total)`, "unified", ""),
    v("structured_ab", `${la} (Structured A & B)`, "structured", "ab"),
    v("multi_pp12", `${la} with PP1 & PP2`, "multi_section", "pp12")
  ];
}

/** Legacy SUB_STRUCT_OPTS — imis-exam-workflow-pipeline.js L71-79 */
const SUB_STRUCT_OPTS = Object.freeze({
  structured: [
    { value: "ab", label: "A & B", parts: ["A", "B"] },
    { value: "abc", label: "A, B & C", parts: ["A", "B", "C"] },
    { value: "grm_read", label: "Grammar, Reading & Total", parts: ["Grammar", "Reading", "Total"] },
    { value: "grm_comp", label: "Grammar, Composition & Total", parts: ["Grammar", "Composition", "Total"] },
    { value: "lug_kus", label: "Lugha, Kusoma & Jumla", parts: ["Lugha", "Kusoma", "Jumla"] },
    { value: "lug_insha", label: "Lugha, Insha & Jumla", parts: ["Lugha", "Insha", "Jumla"] }
  ],
  multi_section: [
    { value: "pp12", label: "PP1 & PP2", parts: ["PP1", "PP2"] },
    { value: "pp123", label: "PP1, PP2 & PP3", parts: ["PP1", "PP2", "PP3"] }
  ]
});

/** Legacy exam types — Exam Generation question bank, imis-exam-workflow-pipeline.js L24408 */
const EXAM_TYPE_OPTS = Object.freeze([
  { value: "structured", label: "Structured" },
  { value: "multi_section", label: "Multi-section" },
  { value: "unified", label: "Unified / Total" }
]);

async function getInSessionCatalog(dbQuery, institutionId, batchId, grade = "") {
  const [batches, batchGen, windowRow] = await Promise.all([
    scopeCatalogSvc().listBatches(dbQuery, institutionId),
    getBatchGenerationCatalog(dbQuery, institutionId),
    batchId
      ? dbQuery(
          `SELECT window_status, window_start, window_end FROM exam_registration_windows
           WHERE institution_id=? AND batch_id=? LIMIT 1`,
          [institutionId, batchId]
        ).catch(() => [])
      : Promise.resolve([])
  ]);
  let streams = [];
  if (batchId && grade) {
    streams = (await getStreamsForGrade(dbQuery, institutionId, grade, batchId)).streams;
  }
  const win = windowRow[0] || {};
  return {
    batches,
    grades: ["All", "Selected", ...batchGen.institution_grades],
    streams,
    window_status: win.window_status || "Closed",
    window_start: win.window_start || null,
    window_end: win.window_end || null,
    source: "listBatches + batch-generation grades + exam_registration_windows + scoped streams"
  };
}

module.exports = {
  EXAM_SESSION_PRESETS,
  TERMS,
  COMPREHENSIVE_SCHOOL_LAS,
  SUB_STRUCT_OPTS,
  EXAM_TYPE_OPTS,
  buildAcademicYears,
  comprehensiveGradeLearningAreas,
  getBatchGenerationCatalog,
  getLearningAreasForGrade,
  getStreamsForGrade,
  getPlanningCatalog,
  getExamGenerationCatalog,
  getInSessionCatalog,
  getStructureVariantsForLa,
  getInstitutionMeta
};
