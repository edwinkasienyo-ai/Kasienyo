#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const pdf = require("pdf-parse");
const { query } = require("../src/config/db");
const { parseWanyamaProvisionalPdf, parseGradeSection } = require("../src/services/wanyamaProvisionalMeritParser");

const WANYAMA = 4;
const BATCH_ID = 58;
const PDF = "C:/Users/PSC-0013/Downloads/THE Provisional Merit List 26-27-02-ET-SEL-001.pdf";

const TARGET_NAMES = [
  "CHRISPINE OMONDI", "DWAYNE JAMAL", "FIDELIS OMULO", "MARK MANDELA", "WILLIAM ONYANGO",
  "NICOLE JACKY", "ALEX OTIENO", "VIVIEN ROZYL", "BRIANA KAGEHA", "CLINTON OCHIENG"
];

function norm(s) {
  return String(s || "").replace(/\s+/g, " ").trim().toUpperCase();
}

(async () => {
  const parsed = await parseWanyamaProvisionalPdf(PDF);
  const parsedNames = new Set();
  for (const g of [9, 8, 7]) {
    for (const l of parsed.grades[g].learners) parsedNames.add(norm(l.name));
  }

  const registered = await query(
    `SELECT l.id, l.full_name, l.grade, l.stream
     FROM learners l
     INNER JOIN exam_candidate_registrations r ON r.learner_id=l.id AND r.batch_id=?
     WHERE l.institution_id=? AND l.grade IN ('Grade 7','Grade 8','Grade 9')
     ORDER BY l.grade, l.full_name`,
    [BATCH_ID, WANYAMA]
  );

  const withMarks = await query(
    `SELECT learner_id, COUNT(*) mark_count
     FROM exam_marks_records WHERE institution_id=? AND batch_id=?
     GROUP BY learner_id`,
    [WANYAMA, BATCH_ID]
  );
  const markMap = new Map(withMarks.map((r) => [Number(r.learner_id), Number(r.mark_count)]));

  const missingMarks = registered.filter((l) => !markMap.get(l.id) || markMap.get(l.id) < 9);
  const notInPdf = registered.filter((l) => !parsedNames.has(norm(l.full_name)));

  console.log("=== SUMMARY ===");
  console.log("Parsed PDF learners:", parsedNames.size);
  console.log("Registered batch 58 G7-9:", registered.length);
  console.log("With full marks (9+):", registered.filter((l) => (markMap.get(l.id) || 0) >= 9).length);
  console.log("Missing/incomplete marks:", missingMarks.length);
  console.log("Registered but not in PDF parse:", notInPdf.length);

  console.log("\n=== MISSING MARKS ===");
  for (const l of missingMarks) {
    console.log(l.id, l.grade, l.stream, l.full_name, "marks:", markMap.get(l.id) || 0);
  }

  console.log("\n=== TARGET 10 NOT IN PDF PARSE ===");
  for (const n of TARGET_NAMES) {
    const inPdf = parsedNames.has(norm(n));
    const db = registered.find((l) => norm(l.full_name) === norm(n));
    console.log(n, "pdf:", inPdf, "db:", db ? `${db.id} ${db.grade} ${db.stream}` : "NOT REGISTERED");
  }

  // Stream lookup from other Wanyama batches
  const otherBatches = await query(
    `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? AND id!=? ORDER BY id`,
    [WANYAMA, BATCH_ID]
  );
  console.log("\n=== STREAM FROM OTHER EXAMS (missing marks learners) ===");
  for (const l of missingMarks.slice(0, 20)) {
    const streams = await query(
      `SELECT DISTINCT r.batch_id, b.batch_number, r.stream, r.grade
       FROM exam_candidate_registrations r
       JOIN exam_batch_numbers b ON b.id=r.batch_id
       WHERE r.institution_id=? AND r.learner_id=?
       ORDER BY r.batch_id DESC`,
      [WANYAMA, l.id]
    );
    console.log(l.full_name, JSON.stringify(streams));
  }

  // Raw PDF lines containing target names
  const text = (await pdf(fs.readFileSync(PDF))).text;
  console.log("\n=== RAW PDF LINES FOR TARGET NAMES ===");
  for (const n of TARGET_NAMES) {
    const first = n.split(" ")[0];
    const lines = text.split(/\r?\n/).filter((line) => line.toUpperCase().includes(first));
    if (lines.length) console.log(n, "=>", lines.slice(0, 2).join(" | "));
    else console.log(n, "=> NOT FOUND IN PDF TEXT");
  }

  // Find unparsed candidate lines in grade sections
  console.log("\n=== UNPARSED LINES IN GRADE SECTIONS ===");
  for (const g of [9, 8, 7]) {
    const marker = `▸ GRADE ${g} — All Learners`;
    const start = text.indexOf(marker);
    const next = text.slice(start + marker.length).search(/▸ GRADE \d+ — All Learners/);
    const chunk = next >= 0 ? text.slice(start, start + marker.length + next) : text.slice(start);
    const lines = chunk.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const parsedSet = new Set(parsed.grades[g].learners.map((l) => norm(l.name)));
    let unparsed = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!/^\d{1,2}/.test(line)) continue;
      const nextLine = lines[i + 1] || "";
      if (/^\d{2,4}(EE|ME|AE|BE)/i.test(nextLine)) {
        const m = line.match(/^(\d{1,2})(.+?)(\d{18})$/);
        if (m) {
          const nameGuess = norm(m[2].replace(/^[A-Z]\s*/, ""));
          if (!parsedSet.has(nameGuess) && !parsedSet.has(norm(m[2]))) {
            unparsed++;
            if (unparsed <= 5) console.log(`G${g} unparsed:`, line, "|", nextLine);
          }
        }
      }
    }
    console.log(`G${g} unparsed count:`, unparsed);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
