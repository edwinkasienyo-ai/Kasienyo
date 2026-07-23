#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { buildInstitutionMeritReport } = require("../src/services/institutionMeritReportService");
const { query } = require("../src/config/db");

(async () => {
  const report = await buildInstitutionMeritReport(query, 3, {
    batch_number: "26-27-02-HS-9-001",
    exam_type: "Head Start",
    term: "Term 2",
    academic_year: "2026/2027",
    user: { full_name: "Verify", role: "HOI" }
  });
  const rows = report.fullMeritByGrade?.[0]?.rows || [];
  const rank = (r) => Number(String(r.instRank).replace(/\D/g, "")) || 0;
  const around = rows.filter((r) => rank(r) >= 175 && rank(r) <= 195);
  around.forEach((r) => console.log(rank(r), r.name, r.total, r.stream));
  console.log("---");
  const standley = rows.find((r) => /STANDLEY/i.test(r.name));
  console.log("Standley rank:", rank(standley), "total:", standley?.total);
  const last = rows[rows.length - 1];
  console.log("Last:", rank(last), last.name, last.total);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
