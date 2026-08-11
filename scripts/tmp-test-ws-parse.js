#!/usr/bin/env node
"use strict";
const fs = require("fs");
const pdf = require("pdf-parse");

function parseMarksTail(tail) {
  const clean = String(tail || "").replace(/\s+/g, "");
  if (!clean) return [];
  const segs = clean.split(".").filter(Boolean);
  const marks = [];
  for (const seg of segs) {
    const d = seg.replace(/[^\d]/g, "");
    if (!d || d === "00") continue;
    if (d.length <= 4) marks.push(Number(d));
    else if (d.length === 6) marks.push(Number(d.slice(0, 4)), Number(d.slice(4)));
    else if (d.length === 5) marks.push(Number(d.slice(0, 3)), Number(d.slice(3)));
    else marks.push(Number(d));
  }
  return marks.filter((n) => Number.isFinite(n) && n >= 0 && n <= 100);
}

function parseMarksUsingAdmission(admissionNumber, marksPart) {
  const clean = String(marksPart || "").replace(/\s+/g, "").toUpperCase();
  const adm = String(admissionNumber || "").trim().toUpperCase();
  if (adm && clean.includes(adm)) {
    return parseMarksTail(clean.slice(clean.indexOf(adm) + adm.length));
  }
  const lin = clean.match(/^(LIN-\d+)/i);
  if (!lin) return [];
  return parseMarksTail(clean.slice(lin[1].length));
}

function extractRowFromSegment(seg) {
  const streamMatch = seg.match(/Grade\s+9\s+(Blue|Orange|Violet|Yellow)\s*/i);
  if (!streamMatch) return null;
  const stream = streamMatch[1];
  const afterStream = seg.slice(streamMatch.index + streamMatch[0].length);
  const admMatch = afterStream.match(/(LIN-\d+|JOC\/G9\/[A-Z]\/\d+)/i);
  if (!admMatch) return null;
  let name = afterStream.slice(0, admMatch.index).trim().replace(/\s+/g, " ");
  name = name.replace(/^(Blue|Orange|Violet|Yellow)\s*/i, "").trim();
  if (!name) return null;
  return { stream, name, marksPart: afterStream.slice(admMatch.index) };
}

function parsePdfRows(text) {
  const norm = String(text || "").replace(/\s+/g, " ");
  const segments = norm.split(/(?=(?:\d+\s+)?Grade\s+9\s+(?:Blue|Orange|Violet|Yellow)\s*)/i);
  const seen = new Map();
  for (const seg of segments) {
    const row = extractRowFromSegment(seg);
    if (!row) continue;
    const key = `${row.stream}|${row.name.toUpperCase()}`;
    seen.set(key, row);
  }
  return [...seen.values()];
}

const COLS15 = [
  "eng1", "eng2", "engTot", "kis1", "kis2", "kisTot", "maths",
  "is1", "is2", "isTot", "sst", "cre", "agric", "pt", "ca"
];

(async () => {
  const r = await pdf(fs.readFileSync("C:/Users/PSC-0013/Pictures/WHOLE SCHOOL MARKS — GRADES 9 TO 1.pdf"));
  const rows = parsePdfRows(r.text);
  for (const name of ["BRAVIN OBAMA", "JOHANES OTIENO", "DANIEL PHILIP"]) {
    const row = rows.find((x) => x.name.toUpperCase().includes(name.split(" ")[0]) && x.name.toUpperCase().includes(name.split(" ").pop()));
    if (!row) { console.log("NOT FOUND", name); continue; }
    const marks = parseMarksUsingAdmission("LIN-047", row.marksPart);
    const marks2 = parseMarksUsingAdmission("LIN-229", row.marksPart);
    const m = parseMarksTail(row.marksPart.replace(/^LIN-\d+/i, ""));
    console.log("\n===", row.stream, row.name, "===");
    console.log("raw:", row.marksPart.slice(0, 80));
    console.log("parsed count:", m.length, m);
    const obj = {};
    COLS15.forEach((k, i) => { if (m[i] != null) obj[k] = m[i]; });
    console.log("as15:", JSON.stringify(obj));
  }
})();
