#!/usr/bin/env node
"use strict";
/**
 * Per-stream G9 learner counts from photo JSON transcriptions.
 * Uses intersection of Maths + CRE + Pre-Technical (2–3 LA sheets) per stream
 * to approximate exact class size (dedupes OCR duplicates within stream).
 */
const fs = require("fs");
const path = require("path");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const FILES = [
  "joel-handwritten-marks-batch83-wave9-images.json",
  "joel-handwritten-marks-batch83-wave9.json",
  "joel-handwritten-marks-batch83-wave11.json"
];

const SUBJECT_MATCH = {
  mathematics: (s) => /math/i.test(s),
  cre: (s) => /\bcre\b|religious|christian/i.test(s),
  pretech: (s) => /pre.?tech|pretech/i.test(s),
  sst: (s) => /social/i.test(s),
  agri: (s) => /agri|nutrition/i.test(s)
};

function loadSections() {
  const out = [];
  for (const f of FILES) {
    const p = path.join(__dirname, "data", f);
    if (!fs.existsSync(p)) continue;
    const data = JSON.parse(fs.readFileSync(p, "utf8"));
    for (const sec of data.sections || []) {
      if (sec.grade !== "Grade 9") continue;
      out.push(sec);
    }
  }
  return out;
}

function namesForStreamSubject(sections, stream, subjectKey) {
  const match = SUBJECT_MATCH[subjectKey];
  const set = new Set();
  for (const sec of sections) {
    if (sec.stream !== stream) continue;
    const subj = String(sec.subject || "");
    if (!match(subj)) continue;
    for (const row of sec.learners || []) {
      if (row.name && row.mark != null && row.mark !== "") {
        set.add(normalizeName(row.name));
      }
    }
  }
  return set;
}

function intersect(...sets) {
  if (!sets.length) return new Set();
  const [first, ...rest] = sets;
  const out = new Set([...first].filter((n) => rest.every((s) => s.has(n))));
  return out;
}

const sections = loadSections();
const streams = ["Blue", "Orange", "Violet", "Yellow"];

console.log("=== G9 photo JSON per stream (intersection method) ===\n");
let grand = 0;
for (const stream of streams) {
  const maths = namesForStreamSubject(sections, stream, "mathematics");
  const cre = namesForStreamSubject(sections, stream, "cre");
  const pre = namesForStreamSubject(sections, stream, "pretech");
  const sst = namesForStreamSubject(sections, stream, "sst");
  const agri = namesForStreamSubject(sections, stream, "agri");

  const core3 = intersect(maths, cre, pre);
  const core2 = intersect(maths, cre);
  const best = core3.size >= Math.max(50, core2.size * 0.85) ? core3 : core2;

  console.log(`${stream}:`);
  console.log(`  Maths only:        ${maths.size}`);
  console.log(`  CRE only:          ${cre.size}`);
  console.log(`  Pre-tech only:     ${pre.size}`);
  console.log(`  Maths ∩ CRE:       ${core2.size}`);
  console.log(`  Maths ∩ CRE ∩ Pre: ${core3.size}`);
  console.log(`  → Best estimate:   ${best.size}`);
  console.log("");
  grand += best.size;
}
console.log(`Sum of per-stream estimates: ${grand} (target ~261–269 after register dedup)`);

// List photo names that appear in multiple streams (cross-stream dupes)
const byName = new Map();
for (const sec of sections) {
  for (const row of sec.learners || []) {
    if (!row.name) continue;
    const n = normalizeName(row.name);
    if (!byName.has(n)) byName.set(n, new Set());
    byName.get(n).add(sec.stream);
  }
}
const cross = [...byName.entries()].filter(([, ss]) => ss.size > 1);
if (cross.length) {
  console.log(`\nCross-stream name collisions in photos (${cross.length}):`);
  cross.slice(0, 15).forEach(([n, ss]) => console.log(`  ${n}: ${[...ss].join(", ")}`));
}
