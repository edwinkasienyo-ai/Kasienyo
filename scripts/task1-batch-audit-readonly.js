#!/usr/bin/env node
"use strict";
/**
 * TASK 1 — Step 1a/1b: read-only batch audit for Joel Omino (3) and Wanyama (4).
 * Usage: node scripts/task1-batch-audit-readonly.js [--label=production|local]
 */
require("dotenv").config();
const { query, pool } = require("../src/config/db");

const JOEL = 3;
const WANYAMA = 4;

const JOEL_TARGETS = [
  "26-27-01-ET-ALL-001",
  "26-27-02-ET-SEL-001",
  "26-27-02-MT-ALL-001",
];

const WANYAMA_TARGETS = ["26-27-02-ET-SEL-001"];

const LABEL = (process.argv.find((a) => a.startsWith("--label="))?.split("=")[1] || "local").toLowerCase();

async function listBatches(institutionId) {
  return query(
    `SELECT
       b.id,
       b.batch_number,
       b.grade,
       b.exam_session,
       b.academic_year,
       b.term,
       b.status,
       b.created_at,
       b.updated_at,
       (SELECT COUNT(*) FROM exam_marks_records m
         WHERE m.batch_id = b.id AND m.institution_id = b.institution_id) AS marks_count,
       (SELECT COUNT(*) FROM exam_candidate_registrations r
         WHERE r.batch_id = b.id AND r.institution_id = b.institution_id) AS registrations_count,
       (SELECT COUNT(DISTINCT m.learner_id) FROM exam_marks_records m
         WHERE m.batch_id = b.id AND m.institution_id = b.institution_id) AS learners_with_marks
     FROM exam_batch_numbers b
     WHERE b.institution_id = ?
     ORDER BY b.batch_number, b.id`,
    [institutionId]
  );
}

async function institutionName(id) {
  const rows = await query(`SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`, [id]);
  return rows[0]?.institution_name || `institution_${id}`;
}

function batchSuffix(batchNumber) {
  const s = String(batchNumber || "");
  const m = s.match(/(26-27-\d{2}-[A-Z0-9-]+-\d{3,})/);
  return m ? m[1] : s;
}

function matchesTarget(batchNumber, target) {
  const s = String(batchNumber || "");
  return s === target || s.endsWith(target) || batchSuffix(s) === target;
}

function proposeKeepRemove(rows, targets, institutionLabel) {
  const byTarget = new Map(targets.map((t) => [t, []]));
  const other = [];

  for (const r of rows) {
    let matched = false;
    for (const target of targets) {
      if (matchesTarget(r.batch_number, target)) {
        byTarget.get(target).push(r);
        matched = true;
        break;
      }
    }
    if (!matched) other.push(r);
  }
  const proposal = { institution: institutionLabel, keep: [], remove: [], unmatched_targets: [] };

  for (const target of targets) {
    const candidates = byTarget.get(target) || [];
    if (!candidates.length) {
      proposal.unmatched_targets.push({ target, note: "No batch row matching this suffix" });
      continue;
    }
    const sorted = candidates.slice().sort((a, b) => {
      const score = (x) =>
        Number(x.marks_count || 0) * 1000 +
        Number(x.registrations_count || 0) * 10 +
        Number(x.learners_with_marks || 0);
      return score(b) - score(a) || Number(b.id) - Number(a.id);
    });
    const keep = sorted[0];
    proposal.keep.push({
      target,
      id: keep.id,
      batch_number: keep.batch_number,
      status: keep.status,
      marks_count: keep.marks_count,
      registrations_count: keep.registrations_count,
      learners_with_marks: keep.learners_with_marks,
    });
    for (const dup of sorted.slice(1)) {
      proposal.remove.push({
        target,
        id: dup.id,
        batch_number: dup.batch_number,
        status: dup.status,
        marks_count: dup.marks_count,
        registrations_count: dup.registrations_count,
        learners_with_marks: dup.learners_with_marks,
        reason: "duplicate target suffix — merge into keep id then delete",
      });
    }
  }

  for (const r of other) {
    proposal.remove.push({
      target: null,
      id: r.id,
      batch_number: r.batch_number,
      status: r.status,
      marks_count: r.marks_count,
      registrations_count: r.registrations_count,
      learners_with_marks: r.learners_with_marks,
      reason: "not in target batch list",
    });
  }

  return proposal;
}

async function rowCounts() {
  const tables = ["users", "learners", "exam_marks_records", "institutions", "exam_batch_numbers"];
  const out = {};
  for (const t of tables) {
    const rows = await query(`SELECT COUNT(*) AS c FROM \`${t}\``);
    out[t] = Number(rows[0]?.c || 0);
  }
  return out;
}

(async () => {
  const joelName = await institutionName(JOEL);
  const wanyamaName = await institutionName(WANYAMA);
  const joelRows = await listBatches(JOEL);
  const wanyamaRows = await listBatches(WANYAMA);
  const counts = await rowCounts();

  const joelProposal = proposeKeepRemove(joelRows, JOEL_TARGETS, joelName);
  const wanyamaProposal = proposeKeepRemove(wanyamaRows, WANYAMA_TARGETS, wanyamaName);

  console.log(JSON.stringify({
    label: LABEL,
    row_counts: counts,
    joel: { institution_id: JOEL, name: joelName, batches: joelRows, proposal: joelProposal },
    wanyama: { institution_id: WANYAMA, name: wanyamaName, batches: wanyamaRows, proposal: wanyamaProposal },
  }, null, 2));

  if (pool?.end) await pool.end();
})().catch(async (e) => {
  console.error(e);
  if (pool?.end) await pool.end();
  process.exit(1);
});
