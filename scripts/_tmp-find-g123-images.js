#!/usr/bin/env node
"use strict";
const fs = require("fs");
const p =
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb.jsonl";
const lines = fs.readFileSync(p, "utf8").split("\n");
for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  if (!l.includes("image_files")) continue;
  if (
    /Grade [123]|G123|g123|primary|GRAM|HYG|Violet.*Yellow|import-g123|photo marks|Grade 1|Grade 2|Grade 3/i.test(
      l
    )
  ) {
    console.log("LINE", i + 1);
    try {
      const j = JSON.parse(l);
      const t = j.message?.content?.[0]?.text || "";
      console.log(t.slice(0, 3000));
    } catch {
      console.log(l.slice(0, 800));
    }
    console.log("---");
  }
}
