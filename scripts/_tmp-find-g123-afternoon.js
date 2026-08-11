#!/usr/bin/env node
"use strict";
const fs = require("fs");
const p =
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb.jsonl";
const lines = fs.readFileSync(p, "utf8").split("\n");
for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  if (!/Jul 27, 2026, [12]/.test(l) && !/2026-07-27/.test(l)) continue;
  if (/2:[0-5][0-9] PM|1:[0-5][0-9] PM|14:|15:/.test(l) || l.includes("image_files")) {
    console.log("LINE", i + 1);
    try {
      const j = JSON.parse(l);
      const t = j.message?.content?.map((c) => c.text || "").join("\n") || "";
      if (t.includes("image_files") || /Grade [123]|G123|primary|photo|marks sheet/i.test(t)) {
        console.log(t.slice(0, 3000));
        console.log("---");
      }
    } catch {}
  }
}
