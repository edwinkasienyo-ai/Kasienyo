#!/usr/bin/env node
"use strict";

/** Print all CSV learners not matched in DB — by grade and stream with full names. */
require("dotenv").config();
const { readCsvRows, resolveLearner, loadLearnerIndex, gradeNum } = require("./reconcile-csv-marks-joel.js");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const CSV = process.argv.includes("--csv")
  ? process.argv[process.argv.indexOf("--csv") + 1]
  : require("path").join(__dirname, "data", "whole-school-marks-26-27-02-MT-ALL-001.csv");

async function main() {
  const csvRows = readCsvRows(CSV);
  const index = await loadLearnerIndex(JOEL_INST);
  const notFound = [];
  for (const row of csvRows) {
    if (!resolveLearner(row, index)) {
      notFound.push({
        grade: row.grade,
        stream: row.stream || "(no stream)",
        name: row.name,
        admission: row.admission
      });
    }
  }

  const byGrade = {};
  notFound.forEach((r) => {
    byGrade[r.grade] = byGrade[r.grade] || {};
    byGrade[r.grade][r.stream] = byGrade[r.grade][r.stream] || [];
    byGrade[r.grade][r.stream].push(r);
  });

  console.log(`\n[IMIS] CSV learners NOT in database: ${notFound.length} / ${csvRows.length}\n`);
  Object.keys(byGrade)
    .sort((a, b) => (gradeNum(b) || 0) - (gradeNum(a) || 0))
    .forEach((gk) => {
      const streams = byGrade[gk];
      const gradeTotal = Object.values(streams).reduce((n, arr) => n + arr.length, 0);
      console.log(`================ ${gk} (${gradeTotal}) ================`);
      Object.keys(streams).sort().forEach((sk) => {
        const list = streams[sk];
        console.log(`\n  Stream: ${sk} (${list.length})`);
        list.forEach((r, i) => console.log(`    ${i + 1}. ${r.name} (${r.admission})`));
      });
      console.log("");
    });

  console.log(`Total: ${notFound.length}`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
