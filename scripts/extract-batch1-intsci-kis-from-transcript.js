#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");

const transcript = path.join(
  process.env.USERPROFILE || "",
  ".cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/agent-transcripts/6d0893e0-0548-4ab2-abe5-6dcaa37a39cb/subagents/fa67ab68-24dd-4533-abdc-314e3517e193.jsonl"
);
const out = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave11-batch1-intsci-kis.json");

const line = JSON.parse(fs.readFileSync(transcript, "utf8").split(/\r?\n/)[4]);
const text = line.message.content.find((c) => c.type === "text")?.text || "";
const start = text.indexOf("```json") + 7;
const end = text.lastIndexOf("```");
const obj = JSON.parse(text.slice(start, end).trim());
fs.writeFileSync(out, JSON.stringify(obj, null, 2));
console.log("Wrote", out, "sections:", obj.sections.length);
