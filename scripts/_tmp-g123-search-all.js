#!/usr/bin/env node
"use strict";
const fs = require("fs");
const p =
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb.jsonl";
const lines = fs.readFileSync(p, "utf8").split("\n");
const keys = [
  "g123",
  "G123",
  "Grade 2 Yellow",
  "Grade 2 Orange",
  "Grade 3 Yellow",
  "Grade 3 Violet",
  "Grade 3 Orange",
  "Aldone",
  "import-g123",
  "build-g123",
  "primary marks",
  "Transcribe G1",
  "Transcribe G2",
  "Transcribe G3",
];
for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  if (!keys.some((k) => l.includes(k))) continue;
  console.log("LINE", i + 1, "len", l.length);
  if (l.length < 15000) console.log(l.slice(0, 2000));
  else console.log(l.slice(0, 500), "...TRUNCATED...", l.slice(-500));
  console.log("---");
}
