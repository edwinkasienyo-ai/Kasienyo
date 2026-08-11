#!/usr/bin/env node
"use strict";
const fs = require("fs");
const p =
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb.jsonl";
const lines = fs.readFileSync(p, "utf8").split("\n");
for (let i = 3435; i < lines.length; i++) {
  const l = lines[i];
  if (!l) continue;
  if (/g123|G123|Grade 1 Violet|Grade 2|Grade 3|primary|photo marks|build-g123|import-g123|Aldone|WhatsApp.*27.*1[45]/i.test(l)) {
    console.log("LINE", i + 1, "len", l.length);
    console.log(l.slice(0, 5000));
    console.log("---");
  }
}
