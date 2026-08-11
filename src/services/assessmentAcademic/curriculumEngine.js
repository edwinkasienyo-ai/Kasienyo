"use strict";

const cbcGrading = require("./grading/cbcGradingEngine");
const curriculum844Grading = require("./grading/curriculum844GradingEngine");

/**
 * 8-4-4 applies to Form 3 & Form 4 only (phasing out — Form 4 only next year).
 * All Grade 1–9 and PP are CBC.
 */
const CURRICULUM_BY_GRADE = {
  "Form 3": "844",
  "Form 4": "844",
  Form3: "844",
  Form4: "844",
  "Grade 1": "CBC",
  "Grade 2": "CBC",
  "Grade 3": "CBC",
  "Grade 4": "CBC",
  "Grade 5": "CBC",
  "Grade 6": "CBC",
  "Grade 7": "CBC",
  "Grade 8": "CBC",
  "Grade 9": "CBC",
  PP1: "CBC",
  PP2: "CBC",
  "PP 1": "CBC",
  "PP 2": "CBC"
};

function getCurriculumType(gradeOrForm) {
  const g = String(gradeOrForm || "").trim();
  if (CURRICULUM_BY_GRADE[g]) return CURRICULUM_BY_GRADE[g];
  const formMatch = g.match(/^Form\s*(\d+)/i);
  if (formMatch) {
    const n = Number(formMatch[1]);
    if (n === 3 || n === 4) return "844";
  }
  const gradeMatch = g.match(/Grade\s*(\d+)/i);
  if (gradeMatch) return "CBC";
  return "CBC";
}

function gradeLearner(grade, marksData, options = {}) {
  const curriculumType = getCurriculumType(grade);
  return curriculumType === "844"
    ? curriculum844Grading.grade(marksData, options)
    : cbcGrading.grade(marksData, options);
}

function rankLearners(grade, learners, options = {}) {
  const curriculumType = getCurriculumType(grade);
  return curriculumType === "844"
    ? curriculum844Grading.rank(learners, options)
    : cbcGrading.rank(learners, options);
}

module.exports = {
  CURRICULUM_BY_GRADE,
  getCurriculumType,
  gradeLearner,
  rankLearners
};
