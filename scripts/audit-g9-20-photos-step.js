#!/usr/bin/env node
"use strict";
/**
 * Step-by-step audit: each of 20 photos vs session JSON files.
 * Run: node scripts/audit-g9-20-photos-step.js
 */
const fs = require("fs");
const path = require("path");

const DATA = path.join(__dirname, "data");
const MANIFEST = path.join(DATA, "g9-20-photos-manifest.json");

function norm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function loadJson(file) {
  return JSON.parse(fs.readFileSync(path.join(DATA, file), "utf8"));
}

function indexJson(subject) {
  const files = {
    english: "g9-english-session1-voy.json",
    kiswahili: "g9-kiswahili-session1-voy.json",
    "integrated science": "g9-integrated-science-session1-voy.json"
  };
  const key = subject.toLowerCase();
  const spec = loadJson(files[key]);
  const map = new Map();
  for (const l of spec.learners || []) {
    const k = `${l.stream}|${norm(l.name)}`;
    map.set(k, { pp1: l.pp1, pp2: l.pp2, name: l.name });
  }
  return map;
}

function halfVal(n, half) {
  if (n == null) return null;
  return half ? Number(n) + 0.5 : Number(n);
}

function compareLearner(jsonMap, stream, name, pp1, pp2, halfPp2) {
  const p2 = halfVal(pp2, halfPp2);
  if (pp1 == null && p2 == null) {
    return { status: "no_marks_on_photo", json: null };
  }
  const hit = jsonMap.get(`${stream}|${norm(name)}`);
  if (!hit) return { status: "missing_in_json", json: null };
  const ok =
    Number(hit.pp1) === Number(pp1) &&
    Number(hit.pp2) === Number(p2);
  return {
    status: ok ? "ok" : "mark_mismatch",
    json: { pp1: hit.pp1, pp2: hit.pp2, name: hit.name }
  };
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
  const jsonBySubject = {};
  const summary = [];

  console.log("=== G9 PHOTO AUDIT (20 photos, photo order) ===\n");

  for (const photo of manifest.photos) {
    const subj = photo.subject.toLowerCase();
    if (!jsonBySubject[subj]) jsonBySubject[subj] = indexJson(subj);
    const jsonMap = jsonBySubject[subj];

    let withMarks = 0;
    let noMarks = 0;
    let ok = 0;
    let missing = 0;
    let mismatch = 0;
    const issues = [];

    for (const l of photo.learners) {
      const cmp = compareLearner(jsonMap, photo.stream, l.name, l.pp1, l.pp2, l.pp2_half);
      if (cmp.status === "no_marks_on_photo") {
        noMarks++;
        issues.push(`  - ${l.name}: no marks on photo (not in JSON — expected)`);
        continue;
      }
      withMarks++;
      if (cmp.status === "ok") ok++;
      else if (cmp.status === "missing_in_json") {
        missing++;
        issues.push(`  - ${l.name}: MISSING in JSON (photo ${l.pp1}/${l.pp2 ?? l.pp2_half ? l.pp2 + 0.5 : "?"})`);
      } else {
        mismatch++;
        issues.push(
          `  - ${l.name}: MISMATCH photo ${l.pp1}/${l.pp2 ?? "?"} vs JSON ${cmp.json.pp1}/${cmp.json.pp2}`
        );
      }
    }

    const dupNote = photo.duplicate_of ? ` [DUPLICATE of photo #${photo.duplicate_of}]` : "";

    console.log(`--- Photo ${photo.id}${dupNote} ---`);
    console.log(`File: ${photo.file}`);
    console.log(`Grade 9 · ${photo.stream} · ${photo.subject} · ${photo.page}`);
    console.log(
      `Learners on photo: ${photo.learners.length} | With marks: ${withMarks} | No marks (dashes): ${noMarks}`
    );
    console.log(`JSON match: ${ok} ok | ${missing} missing | ${mismatch} mark mismatch`);
    if (issues.length) {
      console.log("Issues:");
      issues.forEach((i) => console.log(i));
    } else {
      console.log("Issues: none");
    }
    console.log("");

    summary.push({
      id: photo.id,
      stream: photo.stream,
      subject: photo.subject,
      page: photo.page,
      total: photo.learners.length,
      withMarks,
      noMarks,
      ok,
      missing,
      mismatch,
      duplicate: Boolean(photo.duplicate_of)
    });
  }

  console.log("=== SUBJECT TOTALS (unique photos only, excluding duplicates) ===");
  const uniq = summary.filter((s) => !s.duplicate);
  for (const subj of ["English", "Kiswahili", "Integrated Science"]) {
    const rows = uniq.filter((s) => s.subject === subj);
    const withMarks = rows.reduce((a, r) => a + r.withMarks, 0);
    const noMarks = rows.reduce((a, r) => a + r.noMarks, 0);
    const ok = rows.reduce((a, r) => a + r.ok, 0);
    const missing = rows.reduce((a, r) => a + r.missing, 0);
    const mismatch = rows.reduce((a, r) => a + r.mismatch, 0);
    console.log(
      `${subj}: ${withMarks} importable marks on photos | ${noMarks} absent/dash | JSON ${ok} ok / ${missing} missing / ${mismatch} mismatch`
    );
  }

  const kisJson = loadJson("g9-kiswahili-session1-voy.json");
  console.log(`\nKiswahili JSON learner count: ${kisJson.learners.length}`);
  console.log("Expected from unique photos: Orange 63 + Violet 69 + Yellow 62 with marks = 194");
  console.log("Yellow photo names total 64 (Boaz Abiya + Edwin Odhiambo have dashes — not importable)");
}

main();
