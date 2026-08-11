"use strict";

/** CBC grades and learning areas for comprehensive public resource seeding. */
const GRADE_LEARNING_AREAS = {
  PP1: ["Language Activities", "Mathematical Activities", "Environmental Activities", "Psychomotor and Creative Activities", "Religious Education Activities"],
  PP2: ["Language Activities", "Mathematical Activities", "Environmental Activities", "Psychomotor and Creative Activities", "Religious Education Activities"],
  "Grade 1": ["Literacy", "Kiswahili", "Mathematical Activities", "Environmental Activities", "Hygiene and Nutrition", "Creative Activities", "Christian Religious Education"],
  "Grade 2": ["Literacy", "Kiswahili", "Mathematical Activities", "Environmental Activities", "Hygiene and Nutrition", "Creative Activities", "Christian Religious Education"],
  "Grade 3": ["Literacy", "Kiswahili", "Mathematical Activities", "Environmental Activities", "Hygiene and Nutrition", "Creative Activities", "Christian Religious Education"],
  "Grade 4": ["English", "Kiswahili", "Mathematics", "Science and Technology", "Social Studies", "Christian Religious Education", "Agriculture and Nutrition"],
  "Grade 5": ["English", "Kiswahili", "Mathematics", "Science and Technology", "Social Studies", "Christian Religious Education", "Agriculture and Nutrition"],
  "Grade 6": ["English", "Kiswahili", "Mathematics", "Science and Technology", "Social Studies", "Christian Religious Education", "Agriculture and Nutrition"],
  "Grade 7": ["English", "Kiswahili", "Mathematics", "Integrated Science", "Social Studies", "Christian Religious Education", "Agriculture", "Pre-Technical Studies"],
  "Grade 8": ["English", "Kiswahili", "Mathematics", "Integrated Science", "Social Studies", "Christian Religious Education", "Agriculture", "Pre-Technical Studies"],
  "Grade 9": ["English", "Kiswahili", "Mathematics", "Integrated Science", "Social Studies", "Christian Religious Education", "Agriculture", "Pre-Technical Studies", "Business Studies"]
};

const DOC_BLUEPRINTS = [
  { resource_type: "scheme_of_work", terms: ["Term 3"], price: 120, suffix: "Scheme of Work" },
  { resource_type: "lesson_plan", terms: ["Term 3"], price: 70, suffix: "Lesson Plan Pack" },
  { resource_type: "lesson_notes", terms: ["Term 3"], price: 0, suffix: "Teacher Notes" },
  { resource_type: "revision_notes", terms: ["Term 3"], price: 85, suffix: "Revision Notes" },
  { resource_type: "record_of_work", terms: ["Term 3"], price: 55, suffix: "Record of Work" },
  { resource_type: "exam_paper", terms: ["Term 3"], price: 150, suffix: "Exam Paper", subtypes: ["End-Term"] },
  { resource_type: "assessment_tool", terms: ["Term 3"], price: 45, suffix: "Assessment Rubric", subtypes: ["Rubric"] }
];

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function buildCatalogEntries(academicYear = "2026") {
  const entries = [];
  Object.entries(GRADE_LEARNING_AREAS).forEach(([grade, areas]) => {
    areas.forEach((learningArea) => {
      DOC_BLUEPRINTS.forEach((bp) => {
        bp.terms.forEach((term, termIdx) => {
          const subtype = bp.subtypes
            ? bp.subtypes[termIdx % bp.subtypes.length]
            : null;
          const title = `${grade} ${learningArea} — ${term} ${bp.suffix}${subtype ? ` (${subtype})` : ""} (${academicYear})`;
          const file_name = `${slugify(`${grade}-${learningArea}-${term}-${bp.resource_type}`)}.txt`;
          entries.push({
            resource_type: bp.resource_type,
            document_subtype: subtype,
            title,
            grade,
            learning_area: learningArea,
            term,
            academic_year: academicYear,
            file_name,
            price_kes: bp.price,
            description: `${bp.suffix} for ${grade} ${learningArea}, ${term} ${academicYear}. CBC-aligned professional document.`
          });
        });
      });
    });
  });
  return entries;
}

module.exports = { GRADE_LEARNING_AREAS, DOC_BLUEPRINTS, buildCatalogEntries };
