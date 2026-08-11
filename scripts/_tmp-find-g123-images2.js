#!/usr/bin/env node
"use strict";
const fs = require("fs");
const paths = [
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb.jsonl",
];
for (const p of paths) {
  const lines = fs.readFileSync(p, "utf8").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.includes("2026-07-27") && !l.includes("Jul 27")) continue;
    if (l.includes("image_files") || /Grade [123]|G123|primary|WhatsApp.*27/i.test(l)) {
      console.log("LINE", i + 1);
      try {
        const j = JSON.parse(l);
        const t = j.message?.content?.[0]?.text || j.message?.content?.map((c) => c.text).join("\n") || "";
        console.log(t.slice(0, 4000));
      } catch {
        console.log(l.slice(0, 1000));
      }
      console.log("---");
    }
  }
}
