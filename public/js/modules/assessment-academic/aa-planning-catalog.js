/**
 * IMIS Assessment & Academic — shared grade / learning-area catalog for planning tabs
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;
  const INST = () => global.IMIS_AA_INST_SCOPE;

  function instQ() {
    return INST().instQ(INST().resolveInstId()) || "";
  }

  function normalizeLas(raw, grade) {
    if (Array.isArray(raw)) return raw.filter(Boolean);
    if (raw && typeof raw === "object" && grade) return raw[grade] || [];
    return [];
  }

  function lasMapFromRaw(raw) {
    if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
    return {};
  }

  async function fetchGrades() {
    const q = instQ();
    let grades = [];
    let lasByGrade = {};
    try {
      const data = await AA().fetchJson(
        `/api/assessment-academic/curriculum/strands-editor?grade=&learning_area=&${q.replace(/^&/, "")}`
      );
      grades = (data.allowed_grades || []).filter(Boolean);
      lasByGrade = lasMapFromRaw(data.allowed_learning_areas);
    } catch (_) {
      /* fall through to batch-generation */
    }
    if (!grades.length) {
      const batch = await AA().fetchJson(
        `/api/assessment-academic/catalog/batch-generation?${q.replace(/^&/, "")}`
      );
      grades = (batch.institution_grades || batch.grade_picker_grades || []).filter(Boolean);
    }
    return { grades, lasByGrade };
  }

  async function fetchLearningAreas(grade, lasByGrade = {}) {
    const gradeLabel = String(grade || "").trim();
    if (!gradeLabel) return [];
    const cached = lasByGrade[gradeLabel];
    if (Array.isArray(cached) && cached.length) return cached;
    const q = instQ();
    try {
      const data = await AA().fetchJson(
        `/api/assessment-academic/curriculum/strands-editor?grade=${encodeURIComponent(gradeLabel)}&learning_area=&${q.replace(/^&/, "")}`
      );
      const las = normalizeLas(data.allowed_learning_areas, gradeLabel);
      if (las.length) return las;
    } catch (_) {
      /* continue */
    }
    const fb = await AA().fetchJson(
      `/api/assessment-academic/catalog/learning-areas?grade=${encodeURIComponent(gradeLabel)}${instQ()}`
    );
    return (fb.learning_areas || []).filter(Boolean);
  }

  async function loadPlanningCatalog() {
    const { grades, lasByGrade } = await fetchGrades();
    const grade = grades[0] || "";
    const learningAreas = grade ? await fetchLearningAreas(grade, lasByGrade) : [];
    return {
      grades,
      lasByGrade,
      grade,
      learning_area: learningAreas[0] || "",
      learningAreas
    };
  }

  global.IMIS_AA_PLANNING_CATALOG = {
    instQ,
    fetchGrades,
    fetchLearningAreas,
    loadPlanningCatalog
  };
})(typeof window !== "undefined" ? window : globalThis);
