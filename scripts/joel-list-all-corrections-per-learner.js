#!/usr/bin/env node
"use strict";
/** List all Joel composite corrections grouped by learner (from applied logs + active batch scan). */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const fs = require("fs");
const path = require("path");

const ACTIVE_ONLY = process.argv.includes("--active-batch");
const reportsDir = path.join(__dirname, "../reports");

const appliedFiles = fs.existsSync(reportsDir)
  ? fs.readdirSync(reportsDir).filter((f) => f.startsWith("joel-composite-corrections-applied-")).sort()
  : [];

const all = [];
for (const f of appliedFiles) {
  const data = JSON.parse(fs.readFileSync(path.join(reportsDir, f), "utf8"));
  (data.corrections || []).forEach((c) => all.push(c));
}

const activeBatch = all.filter((c) => c.batch === "26-27-02-ET-SEL-001" || c.batch_id === 83);
const rows = ACTIVE_ONLY ? activeBatch : all;

const byLearner = new Map();
rows.forEach((c) => {
  const key = `${c.learner_id}|${c.learner_name}`;
  if (!byLearner.has(key)) {
    byLearner.set(key, { name: c.learner_name, grade_stream: c.grade_stream, batch: c.batch, fixes: [] });
  }
  byLearner.get(key).fixes.push(c);
});

const outPath = path.join(reportsDir, `joel-all-corrections-per-learner${ACTIVE_ONLY ? "-active-batch" : ""}.csv`);
const lines = ["Learner,Grade/Stream,Batch,Subject,Parts Entered,Was,Corrected To,Field,Action"];
[...byLearner.values()].sort((a, b) => a.name.localeCompare(b.name)).forEach((learner) => {
  learner.fixes.forEach((c) => {
    lines.push([
      `"${String(learner.name).replace(/"/g, '""')}"`,
      `"${learner.grade_stream}"`,
      learner.batch,
      `"${c.subject}"`,
      `"${c.parts_entered || ""}"`,
      c.before ?? c.system_total_before ?? "",
      c.after ?? c.correct_total ?? "",
      c.total_field || "",
      c.status || "fixed"
    ].join(","));
  });
});
fs.writeFileSync(outPath, lines.join("\n"));

console.log(`Scope: ${ACTIVE_ONLY ? "ACTIVE BATCH (26-27-02-ET-SEL-001)" : "ALL BATCHES"}`);
console.log(`Learners corrected: ${byLearner.size}`);
console.log(`Total fix rows: ${rows.length}`);
console.log(`Report: ${outPath}\n`);

[...byLearner.values()].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 50).forEach((learner) => {
  console.log(`\n${learner.name} (${learner.grade_stream}) — ${learner.batch}`);
  learner.fixes.forEach((c) => {
    const was = c.before ?? c.system_total_before ?? "(blank)";
    const now = c.after ?? c.correct_total;
    console.log(`  ${c.subject}: ${c.parts_entered} | was ${was} → ${now} (${c.total_field})`);
  });
});
if (byLearner.size > 50) console.log(`\n... and ${byLearner.size - 50} more learners in CSV.`);
