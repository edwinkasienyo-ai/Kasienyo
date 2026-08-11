#!/usr/bin/env node
"use strict";
/**
 * Compare legacy-parity catalog vs old-module expected counts for institution #3 (Joel Omino CS)
 */
const { query } = require("../src/config/db");
const aaCatalog = require("../src/services/assessmentAcademic/assessmentAcademicCatalogService");
const { generateBatchNumber } = require("../src/services/assessmentAcademic/batchNumberService");
const cbcLibrary = require("../src/config/cbcLibrary");

const INSTITUTION_ID = 3;

async function main() {
  const inst = await aaCatalog.getInstitutionMeta(query, INSTITUTION_ID);
  const batchGen = await aaCatalog.getBatchGenerationCatalog(query, INSTITUTION_ID);
  const planning = await aaCatalog.getPlanningCatalog(query, INSTITUTION_ID);
  const examGen = await aaCatalog.getExamGenerationCatalog(query, INSTITUTION_ID);

  const legacyYears = aaCatalog.buildAcademicYears(2017, 2069);
  const legacyTerms = aaCatalog.TERMS;
  const legacySessions = aaCatalog.EXAM_SESSION_PRESETS;
  const legacyGrades = ["All", "__selected__", ...(cbcLibrary.getGradesForInstitutionLevelCode(inst.institution_level_code || "CS") || [])];

  console.log("=== INSTITUTION ===");
  console.log(inst);

  console.log("\n=== 1 EXAM BATCH GENERATION — old vs new option counts ===");
  const rows1 = [
    ["Academic Year", legacyYears.length, batchGen.academic_years.length, batchGen.academic_years.length === legacyYears.length ? "MATCH" : "DIFF"],
    ["Term", legacyTerms.length, batchGen.terms.length, batchGen.terms.length === legacyTerms.length ? "MATCH" : "DIFF"],
    ["Exam Session (min presets)", legacySessions.length, batchGen.exam_sessions.length, batchGen.exam_sessions.length >= legacySessions.length ? "MATCH" : "DIFF"],
    ["Grade options", legacyGrades.length, batchGen.grades.length, batchGen.grades.length === legacyGrades.length ? "MATCH" : "DIFF"]
  ];
  rows1.forEach(([k, old, neu, st]) => console.log(`${k}: old=${old} new=${neu} ${st}`));

  console.log("\nOld grade list:", legacyGrades.join(", "));
  console.log("New grade list:", batchGen.grades.join(", "));

  console.log("\n=== Learning areas by grade (comprehensive) ===");
  for (const g of ["Grade 3", "Grade 4", "Grade 7", "Grade 9"]) {
    const la = await aaCatalog.getLearningAreasForGrade(query, INSTITUTION_ID, g);
    console.log(`${g}: ${la.count} areas — ${la.learning_areas.join(" | ")}`);
  }

  console.log("\n=== 5c Batch number curriculum tags ===");
  for (const g of ["Grade 3", "Grade 4", "Form 3", "Form 4"]) {
    const preview = await generateBatchNumber(query, {
      institutionId: INSTITUTION_ID,
      grade: g,
      academicYear: "2026/2027",
      term: "Term 2",
      assessmentType: "ET"
    });
    console.log(`${g} → ${preview.batch_number} (curriculum=${preview.curriculum})`);
  }

  console.log("\n=== 2 EXAMINATION PLANNING ===");
  console.log(`Levels: ${planning.levels.length}, institution grades: ${planning.institution_grades.length}`);

  console.log("\n=== 4 EXAM GENERATION ===");
  console.log(`Approved sessions: ${examGen.exam_sessions.length}, grades: ${examGen.grades.length}`);

  console.log("\n=== 3 IN-SESSION (batch 56, Grade 9) ===");
  const inSess = await aaCatalog.getInSessionCatalog(query, INSTITUTION_ID, 56, "Grade 9");
  console.log(`Grades: ${inSess.grades.length}, streams: ${inSess.streams.length}, window: ${inSess.window_status}`);
  console.log("Streams:", inSess.streams.join(", ") || "(none in registrations)");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
