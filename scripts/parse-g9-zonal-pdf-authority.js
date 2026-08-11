#!/usr/bin/env node
"use strict";
/** Parse Joel G9 Zonal Assessment Script PDF into authority JSON (gender + marks). */
const fs = require("fs");
const path = require("path");
const pdf = require("pdf-parse");

const PDF = process.argv[2]
  || "C:/Users/PSC-0013/Music/Zonal Assessment Script — Grade 9.pdf";
const OUT = path.join(__dirname, "data", "g9-zonal-pdf-authority.json");
const PUB = path.join(__dirname, "..", "public", "data", "g9-zonal-pdf-authority.json");

function normName(s) {
  return String(s || "").toUpperCase().replace(/[^A-Z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

const FIELD_ORDER = [
  "eng1", "eng2", "engTot",
  "kis1", "kis2", "kisTot",
  "maths",
  "is1", "is2", "isTot",
  "sst", "cre", "agric", "ca", "pt",
  "total"
];

function isDashChar(ch) {
  return ch === "—" || ch === "–" || ch === "-";
}

function skipDash(rest, pos) {
  if (rest[pos] === "—" || rest[pos] === "–") return pos + 1;
  if (rest[pos] === "-" && rest[pos + 1] === "-") return pos + 2;
  return pos;
}

function readTwoDigit(rest, pos) {
  if (pos + 1 >= rest.length || !/\d/.test(rest[pos])) return { val: null, pos };
  const val = Number(rest.slice(pos, pos + 2));
  return { val: Number.isFinite(val) ? val : null, pos: pos + 2 };
}

function readCompositeTot(rest, pos, pp1, pp2) {
  if (pos < rest.length && isDashChar(rest[pos])) return { val: null, pos: skipDash(rest, pos) };
  const expected = (pp1 != null && pp2 != null) ? pp1 + pp2 : null;
  if (pos >= rest.length || !/\d/.test(rest[pos])) return { val: null, pos };
  const two = Number(rest.slice(pos, pos + 2));
  const three = pos + 2 < rest.length ? Number(rest.slice(pos, pos + 3)) : NaN;
  if (expected != null) {
    if (two === expected) return { val: two, pos: pos + 2 };
    if (Number.isFinite(three) && three === expected) return { val: three, pos: pos + 3 };
  }
  return { val: Number.isFinite(two) ? two : null, pos: pos + 2 };
}

function readGrandTotal(rest, pos) {
  const digits = rest.slice(pos).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length >= 3) return Number(digits.slice(-3));
  return Number(digits);
}

function parseMarksRest(rest) {
  if (/^[—–\-]+$/.test(rest.replace(/\d/g, "")) && rest.replace(/\D/g, "") === "0") {
    return Object.fromEntries(FIELD_ORDER.map((f) => [f, f === "total" ? 0 : null]));
  }
  const marks = {};
  let pos = 0;
  let eng1 = null;
  let eng2 = null;
  let kis1 = null;
  let kis2 = null;
  let is1 = null;
  let is2 = null;

  for (const field of FIELD_ORDER) {
    while (pos < rest.length && isDashChar(rest[pos])) {
      marks[field] = null;
      pos = skipDash(rest, pos);
      if (field === "eng1") eng1 = null;
      if (field === "eng2") eng2 = null;
      if (field === "kis1") kis1 = null;
      if (field === "kis2") kis2 = null;
      if (field === "is1") is1 = null;
      if (field === "is2") is2 = null;
    }

    if (field === "engTot") {
      const r = readCompositeTot(rest, pos, eng1, eng2);
      marks.engTot = r.val;
      pos = r.pos;
      continue;
    }
    if (field === "kisTot") {
      const r = readCompositeTot(rest, pos, kis1, kis2);
      marks.kisTot = r.val;
      pos = r.pos;
      continue;
    }
    if (field === "isTot") {
      const r = readCompositeTot(rest, pos, is1, is2);
      marks.isTot = r.val;
      pos = r.pos;
      continue;
    }
    if (field === "total") {
      marks.total = readGrandTotal(rest, pos);
      continue;
    }

    if (pos >= rest.length || isDashChar(rest[pos])) {
      marks[field] = null;
      pos = skipDash(rest, pos);
    } else {
      const r = readTwoDigit(rest, pos);
      marks[field] = r.val;
      pos = r.pos;
    }

    if (field === "eng1") eng1 = marks.eng1;
    if (field === "eng2") eng2 = marks.eng2;
    if (field === "kis1") kis1 = marks.kis1;
    if (field === "kis2") kis2 = marks.kis2;
    if (field === "is1") is1 = marks.is1;
    if (field === "is2") is2 = marks.is2;
  }

  return marks;
}

function isMarksAnchorLine(line) {
  return /^[MF][\d—–-]/.test(line)
    || /^[—–-]+[\d]/.test(line)
    || /^[—–-]{4,}\d*$/.test(line);
}

function parseGenderMarksLine(line) {
  if (/^[MF]/.test(line)) {
    const gm = line.match(/^([MF])(.*)$/);
    return { gender: gm[1], marks: parseMarksRest(gm[2]) };
  }
  if (/^[—–-]/.test(line)) {
    return { gender: null, marks: parseMarksRest(line) };
  }
  return null;
}

function isNameToken(line) {
  return /^[A-Z][A-Z'\-\s]*$/i.test(line) && !/^NO\./i.test(line) && !/^BATCH:/i.test(line);
}

function parseLearnerBlocks(lines) {
  const learners = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!isMarksAnchorLine(lines[i])) continue;
    const parsed = parseGenderMarksLine(lines[i]);
    if (!parsed) continue;
    const nameParts = [];
    let j = i - 1;
    while (j >= 0 && isNameToken(lines[j])) {
      nameParts.unshift(lines[j]);
      j -= 1;
    }
    let no = null;
    if (j >= 0 && /^\d+$/.test(lines[j])) no = Number(lines[j]);
    if (!nameParts.length) continue;
    learners.push({
      no,
      name: normName(nameParts.join(" ")),
      gender: parsed.gender,
      marks: parsed.marks
    });
  }
  return learners;
}

(async () => {
  const buf = fs.readFileSync(PDF);
  const parsed = await pdf(buf);
  const lines = parsed.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const learners = parseLearnerBlocks(lines);
  const byName = Object.fromEntries(learners.map((l) => [l.name, l]));
  const out = {
    generated_at: new Date().toISOString(),
    source_pdf: PDF,
    count: learners.length,
    learners,
    byName
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  fs.mkdirSync(path.dirname(PUB), { recursive: true });
  fs.writeFileSync(PUB, JSON.stringify(out));
  console.log(`Parsed ${learners.length} learners -> ${OUT}`);
})().catch((e) => { console.error(e); process.exit(1); });
