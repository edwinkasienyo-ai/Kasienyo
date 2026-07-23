#!/usr/bin/env node
"use strict";
/**
 * Tier 3.6 — concurrent marks entry load test (connection pool / bulk chunk 120).
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const wfSvc = require("../src/services/examWorkflowPipelineService");

const INSTITUTION_ARG = Number(process.argv[2] || process.env.JOEL_OMINO_INSTITUTION_ID || 0);
const CONCURRENCY = Number(process.argv[3] || 10);
const CHUNK = Number(process.argv[4] || 120);

async function resolveInstitutionId() {
  if (INSTITUTION_ARG) return INSTITUTION_ARG;
  const rows = await query(
    `SELECT institution_id, COUNT(*) AS c FROM exam_candidate_registrations
     GROUP BY institution_id ORDER BY c DESC LIMIT 1`
  ).catch(() => []);
  return Number(rows[0]?.institution_id || 0);
}

async function main() {
  const INSTITUTION_ID = await resolveInstitutionId();
  if (!INSTITUTION_ID) {
    console.error("No institution with exam registrations found");
    process.exit(1);
  }
  const regBatch = await query(
    `SELECT batch_id, COUNT(*) AS c FROM exam_candidate_registrations
     WHERE institution_id=? GROUP BY batch_id ORDER BY c DESC LIMIT 1`,
    [INSTITUTION_ID]
  ).catch(() => []);
  const batchId = Number(regBatch[0]?.batch_id || 0);
  if (!batchId) {
    console.error("No registered learners for load test");
    process.exit(1);
  }
  const limit = Math.min(500, Math.max(1, CHUNK));
  const learners = await query(
    `SELECT learner_id, grade, stream FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? LIMIT ${limit}`,
    [INSTITUTION_ID, batchId]
  ).catch(() => []);
  if (!learners.length) {
    console.error("No learners for load test");
    process.exit(1);
  }
  const items = learners.map((l, i) => ({
    batch_id: batchId,
    learner_id: l.learner_id,
    learning_area: "Mathematics",
    grade: l.grade || "Grade 7",
    stream: l.stream || "A",
    marks: 40 + (i % 60),
    idempotency_key: `load-${Date.now()}-${i}`
  }));

  const started = Date.now();
  const workers = Array.from({ length: CONCURRENCY }, (_, w) =>
    wfSvc.saveMarksBulk(query, INSTITUTION_ID, {
      batch_id: batchId,
      items: items.slice(w * 10, (w + 1) * 10),
      idempotency_key: `load-bulk-${Date.now()}-${w}`,
      skip_moderation_sync: true
    }, 900000 + w, "SYSTEM_DEVELOPER", {})
  );
  const results = await Promise.all(workers);
  const elapsed = Date.now() - started;
  const saved = results.reduce((a, r) => a + Number(r.saved || 0), 0);
  console.log(JSON.stringify({
    institution_id: INSTITUTION_ID,
    batchId,
    concurrency: CONCURRENCY,
    chunk: CHUNK,
    elapsed_ms: elapsed,
    total_saved: saved,
    throughput_per_sec: Math.round((saved / (elapsed / 1000)) * 10) / 10
  }, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
