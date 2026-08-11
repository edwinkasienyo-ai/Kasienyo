#!/usr/bin/env node
"use strict";
/** Count unique G9 learners per stream from photo JSON (authoritative transcriptions). */
const fs = require("fs");
const path = require("path");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const FILES = [
  "joel-handwritten-marks-batch83-wave9.json",
  "joel-handwritten-marks-batch83-wave11.json",
  "joel-handwritten-marks-batch83-wave9-images.json"
];
const SUBJECTS = ["mathematics", "cre", "pretech", "pre_technical", "social_studies", "sst", "agriculture"];

const byStream = { Blue: new Set(), Orange: new Set(), Violet: new Set(), Yellow: new Set() };

for (const f of FILES) {
  const p = path.join(__dirname, "data", f);
  if (!fs.existsSync(p)) continue;
  const data = JSON.parse(fs.readFileSync(p, "utf8"));
  for (const sec of data.sections || []) {
    if (sec.grade !== "Grade 9") continue;
    const subj = String(sec.subject || "").toLowerCase();
    if (!SUBJECTS.some((s) => subj.includes(s.replace("_", "")) || subj === s)) continue;
    const stream = sec.stream;
    if (!byStream[stream]) continue;
    for (const row of sec.learners || []) {
      if (row.mark == null || row.mark === "") continue;
      byStream[stream].add(normalizeName(row.name));
    }
  }
}

console.log("=== G9 photo JSON unique learners per stream (Maths/CRE/Pre-tech/SST/Agri) ===");
let total = 0;
for (const [stream, set] of Object.entries(byStream)) {
  console.log(`${stream}: ${set.size}`);
  total += set.size;
}
console.log(`Union (may double-count across streams): ${total}`);

// Per-stream from union of ALL names in photo files
const allNames = { Blue: new Set(), Orange: new Set(), Violet: new Set(), Yellow: new Set() };
for (const f of FILES) {
  const p = path.join(__dirname, "data", f);
  if (!fs.existsSync(p)) continue;
  const data = JSON.parse(fs.readFileSync(p, "utf8"));
  for (const sec of data.sections || []) {
    if (sec.grade !== "Grade 9") continue;
    const stream = sec.stream;
    if (!allNames[stream]) continue;
    for (const row of sec.learners || []) {
      if (row.name) allNames[stream].add(normalizeName(row.name));
    }
  }
}
console.log("\n=== All names mentioned in photo JSON per stream ===");
let unionAll = new Set();
for (const [stream, set] of Object.entries(allNames)) {
  console.log(`${stream}: ${set.size}`);
  set.forEach((n) => unionAll.add(`${stream}|${n}`));
}
console.log(`Total unique stream|name: ${unionAll.size}`);
