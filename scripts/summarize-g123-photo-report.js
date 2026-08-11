#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");
const report = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "reports", "g123-photo-import-report.json"), "utf8"));
const out = path.join(__dirname, "..", "reports", "g123-photo-learner-list-by-stream.md");

const lines = ["# G1–3 Photo Marks — Learner List by Stream", "", `Batch: ${report.batch}`, `Applied: ${report.imported_at}`, ""];

for (const sec of report.sections) {
  lines.push(`## ${sec.grade} ${sec.stream} (${sec.learners.length} learners)`);
  lines.push("");
  lines.push("| # | Name (register) | GRA | COM | LUG | INSH | MAT | ENV | Match |");
  lines.push("|---|-----------------|-----|-----|-----|------|-----|-----|-------|");
  sec.learners.sort((a, b) => a.db_name.localeCompare(b.db_name)).forEach((l, i) => {
    const m = l.marks || {};
    const f = (k) => m[k] != null ? m[k] : "";
    lines.push(`| ${i + 1} | ${l.db_name} | ${f("English Grammar")} | ${f("English Reading")} | ${f("Kiswahili Lugha")} | ${f("Kiswahili Kusoma")} | ${f("Mathematical Activities")} | ${f("Environmental Activities")} | ${l.match} |`);
  });
  if (sec.created?.length) {
    lines.push("");
    lines.push("**Newly added:** " + sec.created.map((c) => c.db).join("; "));
  }
  lines.push("");
}

fs.writeFileSync(out, lines.join("\n") + "\n", "utf8");
console.log("Wrote", out);
