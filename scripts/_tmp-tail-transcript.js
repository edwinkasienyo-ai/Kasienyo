#!/usr/bin/env node
"use strict";
const fs = require("fs");
const p =
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb.jsonl";
const lines = fs.readFileSync(p, "utf8").split("\n");
for (let i = lines.length - 80; i < lines.length; i++) {
  if (i < 0) continue;
  const l = lines[i];
  if (!l.trim()) continue;
  try {
    const j = JSON.parse(l);
    const t = j.message?.content?.map((c) => c.text || "").join(" ") || "";
    if (/Jul 27.*2:|Jul 27.*3:|import-g123|build-g123|Grade 1 Violet|Grade 2 Yellow|image_files/i.test(t)) {
      console.log("LINE", i + 1, j.role, t.slice(0, 400));
    }
  } catch {}
}
