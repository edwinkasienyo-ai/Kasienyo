#!/usr/bin/env node
"use strict";
/** Print human-readable G1-3 composite correction summary from CSV vs expected rules. */
const fs = require("fs");
const path = require("path");

const CSV = process.argv[2] || path.join(__dirname, "data", "whole-school-marks-26-27-02-MT-ALL-001.csv");

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') { inQ = !inQ; continue; }
    if (ch === "," && !inQ) { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

function num(v) {
  const n = Number(String(v || "").trim());
  return Number.isFinite(n) ? n : null;
}

const lines = fs.readFileSync(CSV, "utf8").split(/\r?\n/);
const issues = [];

for (const line of lines) {
  if (!line.trim()) continue;
  const c = parseCsvLine(line);
  if (!/^grade\s*[123]/i.test(c[1] || "")) continue;
  const name = c[3];
  const grm = num(c[5]);
  const read = num(c[6]);
  const tot = num(c[7]);
  const lug = num(c[8]);
  const kus = num(c[9]);
  const jum = num(c[10]);
  const maths = num(c[12]);
  const ila = num(c[13]);

  if (tot != null && grm != null && read != null && Math.abs(tot - (grm + read)) > 0.05) {
    issues.push({ grade: c[1], stream: c[2], name, type: "TOT≠GRM+READ", grm, read, tot, expected: grm + read });
  }
  if (jum != null && lug != null && kus != null && Math.abs(jum - (lug + kus)) > 0.05) {
    issues.push({ grade: c[1], stream: c[2], name, type: "Jumla≠LUG+KUS", lug, kus, jum, expected: lug + kus });
  }
  if (tot === 100 && grm != null && read != null && (grm + read) < 95) {
    issues.push({ grade: c[1], stream: c[2], name, type: "Suspicious TOT=100", grm, read, tot });
  }
  if (jum === 100 && lug != null && kus != null && (lug + kus) < 95) {
    issues.push({ grade: c[1], stream: c[2], name, type: "Suspicious Jumla=100", lug, kus, jum });
  }
}

console.log("=== Source CSV composite check (Grades 1–3) ===");
console.log(`Rows checked; suspicious entries: ${issues.length}\n`);
issues.slice(0, 40).forEach((i) => {
  console.log(`${i.grade} ${i.stream} ${name} — ${i.type}: ${JSON.stringify(i)}`);
});
