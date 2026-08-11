#!/usr/bin/env node
"use strict";
const fs = require("fs");
const lines = fs.readFileSync(
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb.jsonl",
  "utf8"
).split("\n");
for (const lineNo of [961, 631, 1296, 2805]) {
  const j = JSON.parse(lines[lineNo - 1]);
  const t = j.message.content.map((c) => c.text || "").join("\n");
  const paths = [...t.matchAll(/assets[/\\][A-Za-z0-9_\-./\\]+\.png/gi)].map((m) =>
    m[0].replace(/\//g, "\\")
  );
  console.log("LINE", lineNo, "paths", paths.length);
  for (const p of paths) {
    const full = "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/" + p.replace(/\\/g, "/");
    console.log(full, fs.existsSync(full) ? "EXISTS" : "MISSING");
  }
  console.log("QUERY:", (t.match(/<user_query>([\s\S]{0,400})/) || [])[1]?.replace(/\n/g, " "));
  console.log("---");
}
