#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { buildInstitutionMeritReport } = require("../src/services/institutionMeritReportService");
const { buildJoelMeritRow } = require("../src/services/joelOminoLearningAreaGroups");

const BATCH = "26-27-02-HS-9-001";
const INST = 3;

(async () => {
  const batchRows = await query(
    "SELECT id, batch_number, grade FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1",
    [INST, BATCH]
  );
  const bid = batchRows[0]?.id;
  console.log("Batch:", batchRows[0]);

  const stanley = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=? AND grade='Grade 9'
       AND (full_name LIKE '%STANLEY%' OR full_name LIKE '%STANDLEY%' OR admission_number LIKE '%059%')
     ORDER BY full_name, id`,
    [INST]
  );
  console.log("\nStanley/Standley learners:", stanley);

  for (const l of stanley) {
    const marks = await query(
      "SELECT learning_area, marks, special_code FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=? ORDER BY learning_area",
      [INST, bid, l.id]
    );
    const map = {};
    marks.forEach((m) => {
      const code = String(m.special_code || "").toUpperCase();
      map[m.learning_area] = code === "X" || code === "Y" ? code : Number(m.marks);
    });
    const joel = buildJoelMeritRow(map, l.grade);
    console.log(`\n${l.full_name} (${l.admission_number}) id=${l.id} stream=${l.stream}`);
    console.log("  marks rows:", marks.length, "grandTotal:", joel.grandTotal);
    if (marks.length <= 20) console.log("  LAs:", marks.map((m) => `${m.learning_area}=${m.marks ?? m.special_code}`).join(", "));
  }

  const dupes = await query(
    `SELECT LOWER(TRIM(full_name)) AS nm, COUNT(*) AS c, GROUP_CONCAT(id) AS ids, GROUP_CONCAT(admission_number) AS adms
     FROM learners WHERE institution_id=? AND grade='Grade 9'
     GROUP BY LOWER(TRIM(full_name)) HAVING c > 1 ORDER BY c DESC LIMIT 30`,
    [INST]
  );
  console.log("\nDuplicate G9 names:", dupes.length);
  dupes.slice(0, 15).forEach((d) => console.log(" ", d.nm, d.c, d.ids, d.adms));

  const report = await buildInstitutionMeritReport(query, INST, {
    batch_number: BATCH,
    exam_type: "Head Start",
    term: "Term 2",
    academic_year: "2026/2027",
    user: { full_name: "Audit", role: "HOI" }
  });
  if (report.error) {
    console.error("Report error:", report.error);
    process.exit(1);
  }

  const rows = report.fullMeritByGrade?.[0]?.rows || [];
  console.log("\nReport rows:", rows.length);
  const daniel = rows.find((r) => /DANIEL PHILIP/i.test(r.name));
  const standleyR = rows.filter((r) => /STANLEY|STANDLEY/i.test(r.name) && /OCHIENG/i.test(r.name));
  const john = rows.find((r) => /JOHN OTIENO/i.test(r.name));
  console.log("Daniel:", daniel ? { rank: daniel.instRank, total: daniel.total, adm: daniel.adm } : null);
  console.log("Standley rows:", standleyR.map((r) => ({ rank: r.instRank, total: r.total, adm: r.adm, name: r.name, scores: r.scores?.slice(0, 5) })));
  console.log("John Otieno:", john ? { rank: john.instRank, total: john.total } : null);

  const zeroX = rows.filter((r) => r.total === 0 || (r.scores && r.scores.every((s) => s === "X")));
  console.log("Rows with total 0 or all X:", zeroX.length);
  zeroX.slice(0, 5).forEach((r) => console.log(" ", r.instRank, r.adm, r.name, r.total));

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
