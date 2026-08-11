#!/usr/bin/env node
"use strict";
const http = require("http");
const { query } = require("../src/config/db");
const { runAutomaticGrading } = require("../src/services/assessmentAcademic/automaticGradingService");

function pingHealth() {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    http.get("http://127.0.0.1:5080/api/assessment-academic/health", (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve({ ms: Date.now() - t0, status: res.statusCode, body: body.slice(0, 80) }));
    }).on("error", reject);
  });
}

(async () => {
  const screens = [
    { name: "health (baseline)", fn: () => pingHealth() },
    {
      name: "automatic-grading batch56 G9",
      fn: async () => {
        const t0 = Date.now();
        const r = await runAutomaticGrading(query, { institutionId: 3, batchId: 56, grade: "Grade 9" });
        return { ms: Date.now() - t0, status: 200, body: `learners=${r.learner_count} server=${r.elapsed_ms}ms` };
      }
    }
  ];
  for (const s of screens) {
    const r = await s.fn();
    console.log(`${s.name}: ${r.ms}ms status=${r.status} ${r.body}`);
  }
  console.log("\nConcurrent: grading + health ping");
  const t0 = Date.now();
  const [grade, health] = await Promise.all([
    runAutomaticGrading(query, { institutionId: 3, batchId: 56, grade: "Grade 9" }),
    pingHealth()
  ]);
  console.log(`grading: ${grade.elapsed_ms}ms (${grade.learner_count} learners)`);
  console.log(`health during grading: ${health.ms}ms status=${health.status}`);
  console.log(`total parallel: ${Date.now() - t0}ms`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
