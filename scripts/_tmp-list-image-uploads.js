#!/usr/bin/env node
"use strict";
const fs = require("fs");
const p =
  "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb.jsonl";
const lines = fs.readFileSync(p, "utf8").split("\n");
for (let i = 0; i < lines.length; i++) {
  if (!lines[i].includes("image_files")) continue;
  try {
    const j = JSON.parse(lines[i]);
    const t = j.message?.content?.map((c) => c.text || "").join("\n") || "";
    const imgCount = (t.match(/\.png/g) || []).length;
    const query = t.match(/<user_query>([\s\S]*?)<\/user_query>/)?.[1]?.slice(0, 200) || "";
    if (imgCount >= 4) {
      console.log("LINE", i + 1, "images", imgCount, "role", j.role);
      console.log("QUERY:", query.replace(/\n/g, " "));
      const paths = [...t.matchAll(/assets\\([^\s"]+\.png)/g)].map((m) => m[1]);
      console.log("FIRST:", paths[0]);
      console.log("LAST:", paths[paths.length - 1]);
      console.log("---");
    }
  } catch {}
}
