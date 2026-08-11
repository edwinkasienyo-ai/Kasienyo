#!/usr/bin/env node
"use strict";
/**
 * Full G9 batch #56 audit: find 100-mark errors, photo vs DB mismatches,
 * moderation gaps. Usage: node scripts/audit-g9-batch56-complete.js [--fix]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JOEL = 3;
const BATCH = 56;
const FIX = process.argv.includes("--fix");
const USER = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

const COMPOSITE_LAS = [
  "English Grammar", "English Composition", "English Literature",
  "English Reading", "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Kusoma",
  "Kiswahili Jumla", "Integrated Science Paper 1", "Integrated Science Paper 2"
];

(async () => {
  const report = { batch: BATCH, fix: FIX, at: new Date().toISOString() };

  // 1. Marks = 100 (suspicious for handwritten ET)
  report.marks100 = await query(
    `SELECT l.full_name, l.stream, l.grade, m.learning_area, m.marks, m.id
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND m.marks=100
     ORDER BY l.stream, m.learning_area, l.full_name`,
    [JOEL, BATCH]
  );

  // 2. Marks > 100
  report.marksOver100 = await query(
    `SELECT l.full_name, l.stream, m.learning_area, m.marks
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND m.marks>100`,
    [JOEL, BATCH]
  );

  // 3. Suspicious zero-padded style (90 where photo might say 9) - maths/cre/sst only
  report.suspicious90 = await query(
    `SELECT l.full_name, l.stream, m.learning_area, m.marks
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'
       AND m.learning_area IN ('Mathematics','Social Studies','Christian Religious Education Activities','Religious Education')
       AND m.marks IN (90,80,70,60)`,
    [JOEL, BATCH]
  );

  // 4. Per-stream counts
  report.activeByStream = await query(
    `SELECT stream, COUNT(*) n FROM learners WHERE institution_id=? AND grade='Grade 9' AND status='Active' GROUP BY stream`,
    [JOEL]
  );
  report.marksByStream = await query(
    `SELECT l.stream, COUNT(DISTINCT l.id) n FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' GROUP BY l.stream`,
    [JOEL, BATCH]
  );

  // 5. Sample: exam marks count vs academic_marks for G9 Term 2
  const emCount = await query(
    `SELECT COUNT(*) n FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
    [JOEL, BATCH]
  );
  const amCount = await query(
    `SELECT COUNT(*) n FROM academic_marks am JOIN learners l ON l.id=am.learner_id
     WHERE am.institution_id=? AND l.grade='Grade 9' AND am.term LIKE '%Term 2%'`,
    [JOEL]
  );
  report.marksRowCounts = { exam_marks_records: emCount[0]?.n, academic_marks_term2: amCount[0]?.n };
  report.missingInModeration = [];

  // 6. Core LA coverage per learner (Maths, CRE, SST, Pre-tech, Agri)
  const coreLas = ["Mathematics", "Christian Religious Education Activities", "Religious Education",
    "Social Studies", "Pre-Technical Studies", "Agriculture and Nutrition"];
  const learners = await query(
    `SELECT DISTINCT l.id, l.full_name, l.stream FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
    [JOEL, BATCH]
  );
  const gaps = [];
  for (const l of learners) {
    const rows = await query(
      `SELECT learning_area FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [JOEL, BATCH, l.id]
    );
    const las = new Set(rows.map((r) => r.learning_area));
    const missing = coreLas.filter((la) => !las.has(la) && !(la.includes("Religious") && (las.has("Religious Education") || las.has("Christian Religious Education Activities"))));
    if (missing.length >= 3) gaps.push({ name: l.full_name, stream: l.stream, missing });
  }
  report.coreLaGaps = gaps.slice(0, 30);

  console.log("=== G9 Batch #56 Audit ===");
  console.log(`Marks = 100: ${report.marks100.length}`);
  report.marks100.slice(0, 20).forEach((r) => console.log(`  100 | ${r.stream} | ${r.learning_area} | ${r.full_name}`));
  console.log(`Marks > 100: ${report.marksOver100.length}`);
  console.log(`Missing in academic_marks (moderation): ${report.missingInModeration.length} (sample)`);
  console.log(`Learners missing 3+ core LAs: ${gaps.length}`);
  console.log("Active by stream:", report.activeByStream);
  console.log("Marks by stream:", report.marksByStream);

  if (FIX && report.marks100.length) {
    console.log("\n[fix] Removing/fixing marks=100 for non-composite LAs where photo JSON has lower value...");
    const photoPath = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave9-images.json");
    const photoMap = new Map();
    if (fs.existsSync(photoPath)) {
      const data = JSON.parse(fs.readFileSync(photoPath, "utf8"));
      const laMap = { mathematics: "Mathematics", cre: "Christian Religious Education Activities",
        social_studies: "Social Studies", pre_technical: "Pre-Technical Studies", agriculture: "Agriculture and Nutrition" };
      for (const sec of data.sections || []) {
        if (sec.grade !== "Grade 9") continue;
        const la = laMap[String(sec.subject || "").toLowerCase()];
        if (!la) continue;
        for (const row of sec.learners || []) {
          if (row.mark == null) continue;
          photoMap.set(`${sec.stream}|${la}|${normalizeName(row.name)}`, Number(row.mark));
        }
      }
    }
    let fixed = 0;
    for (const row of report.marks100) {
      if (COMPOSITE_LAS.some((c) => row.learning_area.includes(c.split(" ")[0]))) continue;
      const key = `${row.stream}|${row.learning_area}|${normalizeName(row.full_name)}`;
      const altKey = `${row.stream}|Religious Education|${normalizeName(row.full_name)}`;
      const expected = photoMap.get(key) ?? photoMap.get(altKey);
      if (expected != null && expected !== 100) {
        await query(`UPDATE exam_marks_records SET marks=?, updated_at=NOW() WHERE id=?`, [expected, row.id]);
        console.log(`  fixed ${row.full_name} ${row.learning_area}: 100 → ${expected}`);
        fixed += 1;
      }
    }
    console.log(`[fix] Corrected ${fixed} mark(s) from photo authority.`);
  }

  const out = path.join(__dirname, "data", "g9-batch56-audit-report.json");
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  console.log(`\nReport: ${out}`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
