#!/usr/bin/env node
"use strict";
/**
 * Directive Part A — staged marks-save load test (default 500 virtual workers).
 * Usage: node scripts/run-directive-500-load-test.js [institutionId] [concurrency] [chunk]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const wfSvc = require("../src/services/examWorkflowPipelineService");

const INSTITUTION_ARG = Number(process.argv[2] || process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const CONCURRENCY = Number(process.argv[3] || 500);
const CHUNK = Number(process.argv[4] || 120);
const REPORT_PATH = path.join(__dirname, "reports", "directive-500-load-test.json");

async function resolveInstitutionId() {
  if (INSTITUTION_ARG) return INSTITUTION_ARG;
  const rows = await query(
    `SELECT institution_id, COUNT(*) AS c FROM exam_candidate_registrations
     GROUP BY institution_id ORDER BY c DESC LIMIT 1`
  ).catch(() => []);
  return Number(rows[0]?.institution_id || 0);
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

async function main() {
  const institutionId = await resolveInstitutionId();
  if (!institutionId) {
    console.error("No institution found for load test");
    process.exit(1);
  }

  const regBatch = await query(
    `SELECT batch_id, COUNT(*) AS c FROM exam_candidate_registrations
     WHERE institution_id=? GROUP BY batch_id ORDER BY c DESC LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const batchId = Number(regBatch[0]?.batch_id || 0);
  if (!batchId) {
    console.error("No registered learners for load test");
    process.exit(1);
  }

  const limit = Math.min(500, Math.max(1, CHUNK));
  const learners = await query(
    `SELECT learner_id, grade, stream FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? LIMIT ${limit}`,
    [institutionId, batchId]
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
    stream: l.stream || "Orange",
    marks: 40 + (i % 60),
    idempotency_key: `directive-load-${Date.now()}-${i}`
  }));

  const perWorker = Math.max(1, Math.ceil(items.length / CONCURRENCY));
  const started = Date.now();
  const latencies = [];
  let failures = 0;
  let totalSaved = 0;

  const workers = Array.from({ length: CONCURRENCY }, (_, w) => (async () => {
    const slice = items.map((item, i) => ({
      ...item,
      idempotency_key: `directive-load-${Date.now()}-w${w}-i${i}`
    })).slice(w * perWorker, (w + 1) * perWorker);
    if (!slice.length) return { saved: 0, ms: 0, ok: true };
    const t0 = Date.now();
    try {
      const res = await wfSvc.saveMarksBulk(
        query,
        institutionId,
        {
          batch_id: batchId,
          items: slice,
          idempotency_key: `directive-bulk-${Date.now()}-${w}`,
          skip_moderation_sync: true
        },
        900000 + w,
        "SYSTEM_DEVELOPER",
        {}
      );
      const ms = Date.now() - t0;
      latencies.push(ms);
      totalSaved += Number(res.saved || 0);
      return { saved: Number(res.saved || 0), ms, ok: true, errors: res.errors || [] };
    } catch (err) {
      failures += 1;
      latencies.push(Date.now() - t0);
      return { saved: 0, ms: Date.now() - t0, ok: false, error: err?.message || String(err) };
    }
  })());

  const results = await Promise.all(workers);
  const elapsed = Date.now() - started;
  const report = {
    generated_at: new Date().toISOString(),
    institution_id: institutionId,
    batch_id: batchId,
    concurrency: CONCURRENCY,
    chunk: CHUNK,
    learners_seeded: learners.length,
    elapsed_ms: elapsed,
    total_saved: totalSaved,
    failures,
    throughput_per_sec: elapsed > 0 ? Math.round((totalSaved / (elapsed / 1000)) * 10) / 10 : 0,
    latency_ms: {
      p50: percentile(latencies, 50),
      p95: percentile(latencies, 95),
      p99: percentile(latencies, 99),
      max: latencies.length ? Math.max(...latencies) : 0
    },
    sample_errors: results.filter((r) => !r.ok || (r.errors && r.errors.length)).slice(0, 5)
  };

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(failures > CONCURRENCY * 0.05 ? 1 : 0);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
