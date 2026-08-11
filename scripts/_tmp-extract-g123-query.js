#!/usr/bin/env node
"use strict";
const fs = require("fs");
const paths = [
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/0a7cc177-4835-4487-8f18-3e527eea97d0/subagents/134c69c8-3517-4101-80e4-a91a18064fd9.jsonl",
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb/subagents/8d4f1bf3-cafb-49ab-ad8e-18c27acd2c42.jsonl",
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/8d4f1bf3-cafb-49ab-ad8e-18c27acd2c42/8d4f1bf3-cafb-49ab-ad8e-18c27acd2c42.jsonl"
];
for (const p of paths) {
  if (!fs.existsSync(p)) continue;
  const line = fs.readFileSync(p, "utf8").split("\n")[0];
  const j = JSON.parse(line);
  const t = j.message.content.find((c) => c.type === "text")?.text || "";
  fs.writeFileSync(p.replace(/\.jsonl$/, "-query.txt"), t);
  console.log("WROTE", p.replace(/\.jsonl$/, "-query.txt"), "len", t.length);
}
