#!/usr/bin/env node
"use strict";
/**
 * Build G9 20-photo manifest for step-by-step audit.
 * Writes scripts/data/g9-20-photos-manifest.json
 *
 * Learner marks sourced from photo transcriptions in build-g9-photo-sessions-voy.js
 * and g9-english-session1-voy.json (+ wave11 english supplements for page-1 sheets).
 */
const fs = require("fs");
const path = require("path");

const DATA = path.join(__dirname, "data");
const OUT = path.join(DATA, "g9-20-photos-manifest.json");
const VOY = path.join(__dirname, "build-g9-photo-sessions-voy.js");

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

/** Parse row(...) blocks grouped by // ── SECTION ── comments from voy builder. */
function parseVoyPages() {
  const src = fs.readFileSync(VOY, "utf8");
  const pages = {};
  let cur = null;
  for (const line of src.split("\n")) {
    const cm = line.match(/\/\/ ── (.+?) ──/);
    if (cm) {
      cur = cm[1].trim();
      pages[cur] = [];
      continue;
    }
    const m = line.match(/row\("([^"]+)", "([^"]+)", ([^,]+), ([^)]+)\)/);
    if (!m || !cur) continue;
    let pp1 = m[3].trim();
    let pp2 = m[4].trim();
    let pp2_half = false;
    if (pp2.includes("half(")) {
      pp2_half = true;
      pp2 = pp2.replace(/half\(([^)]+)\)/, "$1");
    }
    if (pp1 === "null") pp1 = null;
    else pp1 = Number(pp1);
    if (pp2 === "null") pp2 = null;
    else pp2 = Number(pp2);
    pages[cur].push({ stream: m[1], name: m[2], pp1, pp2, pp2_half });
  }
  return pages;
}

function toManifestLearner(row) {
  if (row.pp1 == null && row.pp2 == null) {
    return { name: row.name, pp1: null, pp2: null };
  }
  const l = { name: row.name, pp1: row.pp1, pp2: row.pp2 };
  if (row.pp2_half) l.pp2_half = true;
  return l;
}

function voyRows(key, pages) {
  return (pages[key] || []).map(toManifestLearner);
}

function indexEnglishSources() {
  const map = new Map();
  const add = (stream, l) => {
    if (!l?.name) return;
    const key = `${stream}|${norm(l.name)}`;
    const existing = map.get(key) || {};
    const pp1 = l.pp1 != null ? Number(l.pp1) : existing.pp1 ?? null;
    const pp2 = l.pp2 != null ? Number(l.pp2) : existing.pp2 ?? null;
    if (pp1 == null && pp2 == null && l.mark != null) return; // total-only — skip unless no better
    const out = { name: l.name, pp1, pp2 };
    if (l.pp2_half) out.pp2_half = true;
    if (pp1 != null || pp2 != null) map.set(key, out);
  };

  const session = loadJson("g9-english-session1-voy.json");
  for (const l of session.learners || []) add(l.stream, l);

  for (const file of [
    "g9-english-orange-from-wave11.json",
    "g9-english-violet-from-wave11.json",
    "g9-english-yellow-from-wave11.json"
  ]) {
    const d = loadJson(file);
    for (const l of d.learners || []) add(d.stream, l);
  }

  const w11 = JSON.parse(
    fs.readFileSync(path.join(DATA, "joel-handwritten-marks-batch83-wave11.json"), "utf8")
  );
  for (const sec of w11.sections || []) {
    if (sec.subject !== "english") continue;
    for (const l of sec.learners || []) add(sec.stream, l);
  }
  return map;
}

function englishByNames(stream, names, engMap) {
  return names.map((name) => {
    const hit =
      engMap.get(`${stream}|${norm(name)}`) ||
      [...engMap.entries()].find(([k, v]) => k.startsWith(`${stream}|`) && k.includes(norm(name).split(" ")[0]) && k.includes(norm(name).split(" ").slice(-1)[0]))?.[1];
    if (hit) {
      const l = { name, pp1: hit.pp1, pp2: hit.pp2 };
      if (hit.pp2_half) l.pp2_half = true;
      return l;
    }
    return { name, pp1: null, pp2: null };
  });
}

function namesFromVoy(pages, key) {
  return (pages[key] || []).map((r) => r.name);
}

/** Sheet #1–32 includes Boaz Abiya and Edwin Odhiambo (blank marks) after the 30 transcribed names. */
function yellowPage1Names(base30) {
  const out = [...base30];
  if (!out.some((n) => norm(n) === norm("Boaz Abiya"))) out.push("Boaz Abiya");
  if (!out.some((n) => norm(n) === norm("Edwin Odhiambo"))) out.push("Edwin Odhiambo");
  return out;
}

function clonePhoto(photo) {
  return {
    ...photo,
    learners: photo.learners.map((l) => ({ ...l }))
  };
}

function main() {
  const pages = parseVoyPages();
  const engMap = indexEnglishSources();

  const kisOrangeP1 = namesFromVoy(pages, "KISWAHILI Orange (64)").slice(0, 32);
  const kisOrangeP2 = namesFromVoy(pages, "KISWAHILI Orange (64)").slice(32);
  const kisVioletP1 = namesFromVoy(pages, "KISWAHILI Violet (69)").slice(0, 32);
  const kisVioletP2 = namesFromVoy(pages, "KISWAHILI Violet (69)").slice(32);
  const kisYellowP1 = yellowPage1Names(namesFromVoy(pages, "KISWAHILI Yellow (64)").slice(0, 30));
  const kisYellowP2 = namesFromVoy(pages, "KISWAHILI Yellow (64)").slice(30);

  const photos = [];
  const add = (spec) => photos.push(spec);

  // Photos 1–4: Integrated Science
  add({
    id: 1,
    file: "WhatsApp_Image_2026-07-26_at_12.08.48",
    grade: "Grade 9",
    stream: "Violet",
    subject: "Integrated Science",
    page: "page2",
    learners: voyRows("INTEGRATED SCIENCE Violet page2 (37)", pages)
  });
  add({
    id: 2,
    file: "WhatsApp_Image_2026-07-26_at_12.08.27",
    grade: "Grade 9",
    stream: "Violet",
    subject: "Integrated Science",
    page: "page1",
    learners: voyRows("INTEGRATED SCIENCE Violet page1 (32)", pages)
  });
  add({
    id: 3,
    file: "WhatsApp_Image_2026-07-26_at_12.09.06",
    grade: "Grade 9",
    stream: "Yellow",
    subject: "Integrated Science",
    page: "page2",
    learners: voyRows("INTEGRATED SCIENCE Yellow page2 (31 valid; Christian Omusina skipped)", pages)
  });
  add({
    id: 4,
    file: "WhatsApp_Image_2026-07-26_at_12.08.04",
    grade: "Grade 9",
    stream: "Yellow",
    subject: "Integrated Science",
    page: "page1",
    learners: voyRows("INTEGRATED SCIENCE Yellow page1 (32)", pages)
  });

  // Photos 5–10: Kiswahili
  add({
    id: 5,
    file: "WhatsApp_Image_2026-07-26_at_12.07.31",
    grade: "Grade 9",
    stream: "Violet",
    subject: "Kiswahili",
    page: "page2",
    learners: voyRows("KISWAHILI Violet (69)", pages).slice(32)
  });
  add({
    id: 6,
    file: "WhatsApp_Image_2026-07-26_at_12.07.11",
    grade: "Grade 9",
    stream: "Orange",
    subject: "Kiswahili",
    page: "page2",
    learners: voyRows("KISWAHILI Orange (64)", pages).slice(32)
  });
  add({
    id: 7,
    file: "WhatsApp_Image_2026-07-26_at_12.06.44",
    grade: "Grade 9",
    stream: "Violet",
    subject: "Kiswahili",
    page: "page1",
    learners: voyRows("KISWAHILI Violet (69)", pages).slice(0, 32)
  });
  add({
    id: 8,
    file: "WhatsApp_Image_2026-07-26_at_12.06.28",
    grade: "Grade 9",
    stream: "Orange",
    subject: "Kiswahili",
    page: "page1",
    learners: voyRows("KISWAHILI Orange (64)", pages).slice(0, 32)
  });
  add({
    id: 9,
    file: "WhatsApp_Image_2026-07-26_at_12.06.07",
    grade: "Grade 9",
    stream: "Yellow",
    subject: "Kiswahili",
    page: "page2",
    learners: voyRows("KISWAHILI Yellow (64)", pages).slice(30)
  });

  const kisY1 = voyRows("KISWAHILI Yellow (64)", pages).slice(0, 30);
  const kisY1Map = new Map(kisY1.map((l) => [norm(l.name), l]));
  add({
    id: 10,
    file: "WhatsApp_Image_2026-07-26_at_12.05.31",
    grade: "Grade 9",
    stream: "Yellow",
    subject: "Kiswahili",
    page: "page1",
    learners: kisYellowP1.map((name) => {
      if (norm(name) === norm("Boaz Abiya") || norm(name) === norm("Edwin Odhiambo")) {
        return { name, pp1: null, pp2: null };
      }
      return kisY1Map.get(norm(name)) || { name, pp1: null, pp2: null };
    })
  });

  // Photos 11–16: English (name order matches Kiswahili sheets)
  add({
    id: 11,
    file: "WhatsApp_Image_2026-07-26_at_12.05.49",
    grade: "Grade 9",
    stream: "Violet",
    subject: "English",
    page: "page2",
    learners: englishByNames("Violet", kisVioletP2, engMap)
  });
  add({
    id: 12,
    file: "WhatsApp_Image_2026-07-26_at_12.05.10",
    grade: "Grade 9",
    stream: "Violet",
    subject: "English",
    page: "page1",
    learners: englishByNames("Violet", kisVioletP1, engMap)
  });
  add({
    id: 13,
    file: "WhatsApp_Image_2026-07-26_at_12.04.05",
    grade: "Grade 9",
    stream: "Yellow",
    subject: "English",
    page: "page2",
    learners: englishByNames("Yellow", kisYellowP2, engMap)
  });
  add({
    id: 14,
    file: "WhatsApp_Image_2026-07-26_at_12.03.43",
    grade: "Grade 9",
    stream: "Yellow",
    subject: "English",
    page: "page1",
    learners: englishByNames("Yellow", kisYellowP1, engMap).map((l) => {
      if (norm(l.name) === norm("Boaz Abiya") || norm(l.name) === norm("Edwin Odhiambo")) {
        return { name: l.name, pp1: null, pp2: null };
      }
      return l;
    })
  });
  add({
    id: 15,
    file: "WhatsApp_Image_2026-07-26_at_12.02.56",
    grade: "Grade 9",
    stream: "Orange",
    subject: "English",
    page: "page2",
    learners: englishByNames("Orange", kisOrangeP2, engMap)
  });
  add({
    id: 16,
    file: "WhatsApp_Image_2026-07-26_at_12.02.28",
    grade: "Grade 9",
    stream: "Orange",
    subject: "English",
    page: "page1",
    learners: englishByNames("Orange", kisOrangeP1, engMap)
  });

  // Photos 17–20: duplicates
  add({
    id: 17,
    file: "WhatsApp_Image_2026-07-26_at_12.02.08",
    grade: "Grade 9",
    stream: "Yellow",
    subject: "English",
    page: "page2",
    duplicate_of: 13,
    learners: clonePhoto(photos.find((p) => p.id === 13)).learners
  });
  add({
    id: 18,
    file: "WhatsApp_Image_2026-07-26_at_12.01.48",
    grade: "Grade 9",
    stream: "Yellow",
    subject: "English",
    page: "page1",
    duplicate_of: 14,
    learners: clonePhoto(photos.find((p) => p.id === 14)).learners
  });
  add({
    id: 19,
    file: "WhatsApp_Image_2026-07-26_at_12.01.29",
    grade: "Grade 9",
    stream: "Orange",
    subject: "English",
    page: "page2",
    duplicate_of: 15,
    learners: clonePhoto(photos.find((p) => p.id === 15)).learners
  });
  add({
    id: 20,
    file: "WhatsApp_Image_2026-07-26_at_12.01.16",
    grade: "Grade 9",
    stream: "Orange",
    subject: "English",
    page: "page1",
    duplicate_of: 16,
    learners: clonePhoto(photos.find((p) => p.id === 16)).learners
  });

  const manifest = {
    batch_number: "26-27-02-ET-SEL-001",
    grade: "Grade 9",
    photo_count: photos.length,
    photos
  };

  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(manifest, null, 2) + "\n", "utf8");

  console.log(`Wrote ${OUT}\n`);
  console.log("Learner counts per photo:");
  for (const p of photos) {
    const dup = p.duplicate_of ? ` [dup of #${p.duplicate_of}]` : "";
    console.log(
      `  Photo ${String(p.id).padStart(2, " ")}: ${String(p.learners.length).padStart(2, " ")} learners — ${p.subject} ${p.stream} ${p.page}${dup}`
    );
  }
  console.log(`\nTotal photos: ${photos.length}`);
}

main();
