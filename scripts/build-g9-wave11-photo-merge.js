#!/usr/bin/env node
"use strict";
/**
 * Merge all Grade 9 photo/handwritten extract JSON into wave11 for batch 26-27-02-ET-SEL-001.
 * - Normalizes subject names
 * - Merges int_sci/kiswahili sections split by paper (pp1/pp2, lugha/insha/jumla)
 * - Later source files override earlier for same learner+subject
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave11.json");

const SOURCES = [
  path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave11-batch1-intsci-kis.json"),
  path.join(ROOT, "tmp-grade9-extracted-marks.json"),
  path.join(__dirname, "tmp-g9-batch2-extract.json"),
  path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave9-images.json")
];

function normalizeSubject(raw) {
  const s = String(raw || "").toLowerCase().replace(/[\s/-]+/g, "_");
  const map = {
    math: "mathematics",
    maths: "mathematics",
    mathematics: "mathematics",
    english: "english",
    kiswahili: "kiswahili",
    kis: "kiswahili",
    int_sci: "integrated_science",
    integrated_science: "integrated_science",
    integratedscience: "integrated_science",
    sst: "social_studies",
    social_studies: "social_studies",
    socialstudies: "social_studies",
    cre: "cre",
    agriculture: "agriculture",
    agri: "agriculture",
    pretech: "pre_technical",
    pre_technical: "pre_technical",
    pre_technical_studies: "pre_technical",
    creative_arts: "creative_arts",
    creativearts: "creative_arts"
  };
  return map[s] || s;
}

function normalizeStream(stream) {
  const t = String(stream || "").trim();
  if (!t) return t;
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

function learnerKey(name) {
  return String(name || "").trim().toLowerCase();
}

function sectionBucketKey(sec) {
  return `${sec.grade}|${sec.stream}|${sec.subject}`;
}

function mergeLearnerRow(existing, incoming) {
  const out = { ...existing, name: existing.name || incoming.name };
  for (const k of ["mark", "pp1", "pp2", "jum", "tot"]) {
    if (incoming[k] != null && incoming[k] !== "" && incoming[k] !== "-") {
      out[k] = incoming[k];
    }
  }
  return out;
}

/** Expand sections with section-level `paper` into composite rows. */
function expandPaperSections(rawSections) {
  const plain = [];
  const compositeBuckets = new Map();

  for (const sec of rawSections) {
    const grade = sec.grade || "Grade 9";
    const stream = normalizeStream(sec.stream);
    const subject = normalizeSubject(sec.subject);
    const paper = String(sec.paper || "").toLowerCase();

    if (subject === "integrated_science" && (paper === "pp1" || paper === "pp2")) {
      const key = sectionBucketKey({ grade, stream, subject });
      if (!compositeBuckets.has(key)) {
        compositeBuckets.set(key, { grade, stream, subject, learners: new Map() });
      }
      const bucket = compositeBuckets.get(key);
      for (const l of sec.learners || []) {
        const nk = learnerKey(l.name);
        const row = bucket.learners.get(nk) || { name: l.name };
        if (l.mark != null && l.mark !== "" && l.mark !== "-") row[paper] = l.mark;
        bucket.learners.set(nk, row);
      }
      continue;
    }

    if (subject === "kiswahili") {
      const paperMap = { lugha: "pp1", pp1: "pp1", insha: "pp2", pp2: "pp2", jumla: "jum", jum: "jum" };
      const field = paperMap[paper];
      if (field) {
        const key = sectionBucketKey({ grade, stream, subject });
        if (!compositeBuckets.has(key)) {
          compositeBuckets.set(key, { grade, stream, subject, learners: new Map() });
        }
        const bucket = compositeBuckets.get(key);
        for (const l of sec.learners || []) {
          const nk = learnerKey(l.name);
          const row = bucket.learners.get(nk) || { name: l.name };
          if (l.mark != null && l.mark !== "" && l.mark !== "-") row[field] = l.mark;
          else if (l[field] != null && l[field] !== "" && l[field] !== "-") row[field] = l[field];
          bucket.learners.set(nk, row);
        }
        continue;
      }
    }

    plain.push({
      grade,
      stream,
      subject,
      learners: (sec.learners || []).map((l) => {
        const row = { name: l.name };
        if (l.mark != null) row.mark = l.mark;
        if (l.pp1 != null) row.pp1 = l.pp1;
        if (l.pp2 != null) row.pp2 = l.pp2;
        if (l.jum != null) row.jum = l.jum;
        if (l.tot != null) row.tot = l.tot;
        return row;
      })
    });
  }

  for (const bucket of compositeBuckets.values()) {
    plain.push({
      grade: bucket.grade,
      stream: bucket.stream,
      subject: bucket.subject,
      learners: [...bucket.learners.values()]
    });
  }

  return plain;
}

function mergeAllSections(expandedSections) {
  const byKey = new Map();
  for (const sec of expandedSections) {
    const key = sectionBucketKey(sec);
    if (!byKey.has(key)) {
      byKey.set(key, { ...sec, learners: new Map() });
    }
    const bucket = byKey.get(key);
    for (const l of sec.learners || []) {
      const nk = learnerKey(l.name);
      const prev = bucket.learners.get(nk);
      bucket.learners.set(nk, prev ? mergeLearnerRow(prev, l) : { ...l });
    }
  }
  return [...byKey.values()].map((s) => ({
    grade: s.grade,
    stream: s.stream,
    subject: s.subject,
    learners: [...s.learners.values()].sort((a, b) => a.name.localeCompare(b.name))
  }));
}

function loadSections(filePath) {
  if (!fs.existsSync(filePath)) {
    console.warn(`  SKIP missing: ${filePath}`);
    return [];
  }
  const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const sections = data.sections || [];
  console.log(`  ${path.basename(filePath)}: ${sections.length} sections`);
  return sections;
}

function main() {
  let all = [];
  console.log("[build wave11] Loading sources…");
  for (const src of SOURCES) {
    all = all.concat(loadSections(src));
  }

  const expanded = expandPaperSections(all);
  const merged = mergeAllSections(expanded);
  merged.sort((a, b) =>
    `${a.grade}|${a.stream}|${a.subject}`.localeCompare(`${b.grade}|${b.stream}|${b.subject}`)
  );

  const out = {
    batch_number: "26-27-02-ET-SEL-001",
    description: "Grade 9 photo marks wave11 — merged fresh uploads Jul 2026",
    sections: merged
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));

  const rows = merged.reduce((n, s) => n + s.learners.length, 0);
  console.log(`\n[build wave11] Wrote ${OUT}`);
  console.log(`  Sections: ${merged.length}, learner-rows: ${rows}`);
  merged.forEach((s) => {
    console.log(`    ${s.grade} / ${s.stream} / ${s.subject}: ${s.learners.length}`);
  });
}

main();
