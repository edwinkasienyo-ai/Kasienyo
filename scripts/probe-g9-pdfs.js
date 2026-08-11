#!/usr/bin/env node
"use strict";
const fs = require("fs");
const pdf = require("pdf-parse");
const pdfs = [
  "C:/Users/PSC-0013/Desktop/5 Zonal Assessment Script — Grade 9.pdf",
  "C:/Users/PSC-0013/Desktop/Zonal Assessment Script — Grade 9.pdf",
  "C:/Users/PSC-0013/Music/Zonal Assessment Script — Grade 9.pdf",
  "C:/Users/PSC-0013/Documents/WHOLE SCHOOL MARKS — GRADES 9 TO 1.pdf",
  "C:/Users/PSC-0013/Pictures/WHOLE SCHOOL MARKS — GRADES 9 TO 1.pdf"
];
(async () => {
  for (const p of pdfs) {
    try {
      const r = await pdf(fs.readFileSync(p));
      const lines = r.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      console.log("===", p.split("/").pop(), "pages", r.numpages, "lines", lines.length);
      console.log("first15:", lines.slice(0, 15).join("\n"));
    } catch (e) {
      console.log("FAIL", p, e.message);
    }
  }
})();
