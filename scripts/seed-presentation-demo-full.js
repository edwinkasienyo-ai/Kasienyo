#!/usr/bin/env node
"use strict";
/** Seed full IMIS presentation demo — two isolated institutions. */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const { seedFullPresentationDemo } = require("../src/services/presentationDemoSeedService");

(async () => {
  console.log("[IMIS] Seeding presentation demo institutions…");
  const report = await seedFullPresentationDemo();
  console.log("\n=== PRESENTATION DEMO READY ===\n");
  console.log("Login URL:", report.login_url);
  console.log("Shared password:", report.password);
  console.log("\n--- COMPREHENSIVE (Play Group → Grade 9) ---");
  console.log("Institution:", report.comprehensive.institution_name);
  console.log("Code:", report.comprehensive.institution_code);
  console.log("HOI login:", report.comprehensive.credentials.find((c) => c.role === "HEAD_OF_INSTITUTION")?.username);
  console.log("Learners:", report.comprehensive.learners);
  console.log("\n--- SENIOR SECONDARY (G10–12, Form 3/4, pathways) ---");
  console.log("Institution:", report.senior_secondary.institution_name);
  console.log("Code:", report.senior_secondary.institution_code);
  console.log("HOI login:", report.senior_secondary.credentials.find((c) => c.role === "HEAD_OF_INSTITUTION")?.username);
  console.log("Learners:", report.senior_secondary.learners);
  console.log("Timetable entries:", report.senior_secondary.timetable_entries);
  console.log("Exam workflow (CS):", report.comprehensive.extended?.exam?.message || report.comprehensive.extended?.exam?.ok);
  console.log("Exam workflow (SS):", report.senior_secondary.extended?.exam?.message || report.senior_secondary.extended?.exam?.ok);
  console.log("\nFull credentials: reports/presentation-demo-credentials.json");
  process.exit(0);
})().catch((err) => {
  console.error("[IMIS] Presentation demo seed failed:", err.message || err);
  process.exit(1);
});
