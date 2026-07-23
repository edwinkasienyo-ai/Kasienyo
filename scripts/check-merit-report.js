#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { buildInstitutionMeritReport } = require("../src/services/institutionMeritReportService");

(async () => {
  const report = await buildInstitutionMeritReport(query, 3, {
    batch_number: "26-27-02-HS-9-001",
    exam_type: "Head Start",
    term: "Term 2",
    academic_year: "2026/2027",
    user: { full_name: "Test", role: "HOI" }
  });
  if (report.error) {
    console.error(report.error);
    process.exit(1);
  }
  const r = report;
  console.log("joelComposite:", r.joelCompositeLayout, "isJoel:", r.institution?.isJoel);
  const section = r.fullMeritByGrade?.[0];
  const daniel = section?.rows?.find((row) => /DANIEL PHILIP/i.test(row.name));
  if (daniel) {
    console.log("Daniel row:", {
      total: daniel.total,
      pct: daniel.pct,
      mean: daniel.mean,
      instRank: daniel.instRank,
      scoreCells: daniel.scoreCells?.map((c) => `${c.label}:${c.value}`),
      scores: daniel.scores
    });
  }
  const top3 = section?.rows?.slice(0, 3).map((row) => ({ name: row.name, total: row.total, pct: row.pct, rank: row.instRank }));
  console.log("Top 3:", top3);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
