#!/usr/bin/env node
"use strict";
const pdf = require("pdf-parse");
const fs = require("fs");

function parseMarksTail(tail) {
  const clean = String(tail || "").replace(/\s+/g, "");
  const segs = clean.split(".").filter(Boolean);
  const marks = [];
  for (const seg of segs) {
    const d = seg.replace(/[^\d]/g, "");
    if (!d || d === "00") continue;
    marks.push(Number(d));
  }
  return marks.filter((n) => Number.isFinite(n) && n >= 0 && n <= 100);
}

const SUBJECTS = [
  "English Grammar", "English Composition", "English Literature",
  "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
  "Mathematics", "Integrated Science Paper 1", "Integrated Science Paper 2", "Integrated Science",
  "Social Studies", "CRE", "Agriculture", "Pre-Technical Studies", "Creative Arts"
];

(async () => {
  const raw = (await pdf(fs.readFileSync("C:/Users/PSC-0013/Downloads/MARKS  GRADES 9.pdf"))).text;
  const chunks = raw.split(/(?=Grade\s+9\s+(?:Blue|Orange|Violet|Yellow))/i);
  const targets = new Set(["FRANK ODHIAMBO", "JOAN PENDO", "JUDITH MORAA", "KELLY OGUTU", "BRAVIA NICOLE", "BOB RALPH"]);
  for (const chunk of chunks) {
    const up = chunk.toUpperCase();
    for (const t of targets) {
      if (!up.includes(t)) continue;
      const sm = chunk.match(/Grade\s+9\s+(Blue|Orange|Violet|Yellow)/i);
      const adm = chunk.match(/(LIN-\d+|JOC\/G9\/[A-Z]\/\d+)/i);
      if (!sm || !adm) continue;
      const marksPart = chunk.slice(chunk.indexOf(adm[0]) + adm[0].length);
      const marks = parseMarksTail(marksPart);
      const obj = { stream: sm[1] };
      SUBJECTS.forEach((s, i) => { if (marks[i] != null) obj[s] = marks[i]; });
      console.log(t, JSON.stringify(obj));
    }
  }
})();
