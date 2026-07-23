"use strict";

const fs = require("fs");
const path = require("path");

function normalizeStem(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[^\w\s]/g, "")
    .trim();
}

function loadExistingBank(jsonPath) {
  if (!fs.existsSync(jsonPath)) {
    return { section_a: [], section_b: [], keysA: new Set(), keysB: new Set() };
  }
  const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const section_a = Array.isArray(data.section_a) ? data.section_a : [];
  const section_b = Array.isArray(data.section_b) ? data.section_b : [];
  const keysA = new Set(section_a.map((q) => normalizeStem(q.stem)));
  const keysB = new Set(section_b.map((q) => normalizeStem(q.stem)));
  return { section_a, section_b, keysA, keysB, meta: data };
}

function isDuplicate(stem, keys) {
  return keys.has(normalizeStem(stem));
}

function filterNewMcq(items, keysA) {
  const added = [];
  for (const item of items) {
    if (!isDuplicate(item.stem, keysA)) {
      keysA.add(normalizeStem(item.stem));
      added.push(item);
    }
  }
  return added;
}

function filterNewSectionB(items, keysB) {
  const added = [];
  for (const item of items) {
    const stem = item.stem || item.stem_text;
    if (!isDuplicate(stem, keysB)) {
      keysB.add(normalizeStem(stem));
      added.push(item);
    }
  }
  return added;
}

function listImageFiles(dir, limit = 200) {
  if (!fs.existsSync(dir)) return [];
  const exts = new Set([".png", ".jpg", ".jpeg", ".webp"]);
  const files = [];
  function walk(d) {
    for (const name of fs.readdirSync(d)) {
      const full = path.join(d, name);
      const st = fs.statSync(full);
      if (st.isDirectory()) walk(full);
      else if (exts.has(path.extname(name).toLowerCase())) files.push(full);
    }
  }
  walk(dir);
  return files.slice(0, limit);
}

function pickImagesForGrade(grade, rootAssets, count = 8) {
  const gradeDir = path.join(rootAssets, grade);
  const pages = listImageFiles(path.join(gradeDir, "pages"), 120);
  const figures = listImageFiles(path.join(gradeDir, "figures"), 80);
  const pool = [...figures, ...pages];
  if (!pool.length) return [];
  const picked = [];
  for (let i = 0; i < count; i++) {
    picked.push(pool[i % pool.length]);
  }
  return picked;
}

module.exports = {
  normalizeStem,
  loadExistingBank,
  filterNewMcq,
  filterNewSectionB,
  pickImagesForGrade,
  listImageFiles
};
