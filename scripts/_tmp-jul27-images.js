#!/usr/bin/env node
"use strict";
const fs = require("fs");
const lines = fs.readFileSync(
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb.jsonl",
  "utf8"
).split("\n");
const root = "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/";
for (let i = 0; i < lines.length; i++) {
  if (!lines[i].includes("2026-07-27") && !lines[i].includes("Jul 27, 2026")) continue;
  if (!lines[i].includes("image_files") && !lines[i].includes(".png")) continue;
  try {
    const j = JSON.parse(lines[i]);
    const t = j.message.content.map((c) => c.text || "").join("\n");
    const paths = [...t.matchAll(/assets[/\\][A-Za-z0-9_\-./\\]+\.png/gi)].map((m) => root + m[0].replace(/\\/g, "/"));
    if (!paths.length) continue;
    console.log("LINE", i + 1, "role", j.role, "images", paths.length);
    console.log("QUERY:", (t.match(/<user_query>([\s\S]{0,250})/) || [])[1]?.replace(/\n/g, " "));
    for (const p of paths) console.log(p, fs.existsSync(p) ? "OK" : "MISSING");
    console.log("---");
  } catch {}
}
