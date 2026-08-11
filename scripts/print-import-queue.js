#!/usr/bin/env node
"use strict";
/**
 * Print prioritized handwritten import queue from joel-all-grades-streams-gaps.json
 */
const fs = require("fs");
const path = require("path");

const file = path.join(__dirname, "data", "joel-all-grades-streams-gaps.json");
if (!fs.existsSync(file)) {
  console.error("Run audit-all-grades-streams-gaps.js first");
  process.exit(1);
}
const { batch, report } = JSON.parse(fs.readFileSync(file, "utf8"));
const SUBJ_MAP = {
  "English Grammar": "english",
  "English Composition": "english",
  "English Literature": "english",
  "Kiswahili Lugha": "kiswahili",
  "Kiswahili Insha": "kiswahili",
  "Kiswahili Jumla": "kiswahili",
  Mathematics: "mathematics",
  "Integrated Science Paper 1": "integrated_science",
  "Integrated Science Paper 2": "integrated_science",
  Integrated Science: "integrated_science",
  "Pre-Technical Studies": "pre_technical",
  "Social Studies": "social_studies",
  "Agriculture and Nutrition": "agriculture",
  "Christian Religious Education Activities": "cre"
};

console.log(`Import queue — batch #${batch.id} ${batch.batch_number}\n`);
const priority = report.filter((g) => /^Grade [6789]/.test(g.grade));
priority.forEach((g) => {
  const subjects = new Map();
  (g.incomplete || []).forEach((s) => {
    const subj = SUBJ_MAP[s.la] || s.la;
    if (!subjects.has(subj)) subjects.set(subj, []);
    subjects.get(subj).push({ la: s.la, missing: s.missing, pct: Math.round((s.entered / s.total) * 100) });
  });
  if (!subjects.size) return;
  console.log(`${g.grade} / ${g.stream} (${g.learnerCount} learners)`);
  [...subjects.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([subj, rows]) => {
    const worst = rows.sort((a, b) => a.pct - b.pct)[0];
    console.log(`  NEED SHEET: ${subj} — worst ${worst.la} at ${worst.pct}% (${worst.missing} missing)`);
  });
  console.log("");
});
