#!/usr/bin/env node
"use strict";

/**
 * Re-link Joel Omino marks onto the four canonical batches (institution #3).
 * Does NOT touch Wanyama (#4) or End Term 2 batch #56 (already populated).
 *
 *   Batch 57 — Term 1 End Term G1–9  ← end-term-2026-term1.json
 *   Batch 32 — Term 2 Head Start G9 ← exam_moderation_batches.marks_json
 *   Batch 84 — Term 2 Mid Term G1–9 ← whole-school-marks CSV
 *   Batch 56 — Term 2 End Term      ← skipped (marks already present)
 *
 * Usage:
 *   node scripts/relink-joel-marks-four-batches.js --dry-run
 *   node scripts/relink-joel-marks-four-batches.js --apply
 *   node scripts/relink-joel-marks-four-batches.js --apply --only=t1,hs,mt
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { query } = require("../src/config/db");
const { resyncEndTermToExistingBatch } = require("../src/services/joelOminoExamImportService");
const wf = require("../src/services/examWorkflowPipelineService");
const cacheService = require("../src/services/cacheService");
const { standardizeGradeLabel } = require("../src/utils/gradeLabels");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

const BATCHES = {
  t1: { id: 57, number: "042/CS/001-A-26-27-01-ET-ALL", label: "Term 1 End Term" },
  hs: { id: 32, number: "042/CS/001-A-26-27-02-HS-G9", label: "Term 2 Head Start G9" },
  mt: { id: 84, number: "042/CS/001-A-26-27-02-MT-ALL", label: "Term 2 Mid Term" },
  et2: { id: 56, number: "042/CS/001-A-26-27-02-ET-SEL", label: "Term 2 End Term (skip)" }
};

const TERM1_JSON = path.join(__dirname, "data", "joel-omino-parsed", "end-term-2026-term1.json");
const MT_CSV = path.join(__dirname, "data", "whole-school-marks-26-27-02-MT-ALL-001.csv");

const DRY_RUN = process.argv.includes("--dry-run");
const APPLY = process.argv.includes("--apply");
const onlyArg = (() => {
  const m = process.argv.find((a) => a.startsWith("--only="));
  return m ? m.slice(7).split(",").map((s) => s.trim().toLowerCase()) : null;
})();

function shouldRun(key) {
  return !onlyArg || onlyArg.includes(key);
}

async function countMarks(batchId) {
  const rows = await query(
    `SELECT COUNT(*) n, COUNT(DISTINCT learner_id) learners
     FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [JOEL, batchId]
  );
  return { marks: Number(rows[0]?.n || 0), learners: Number(rows[0]?.learners || 0) };
}

async function ensureReg(institutionId, batchId, learner) {
  const lid = Number(learner.learner_id || learner.id || learner.learnerId);
  const byBatch = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [institutionId, batchId, lid]
  );
  if (byBatch[0]?.id) return Number(byBatch[0].id);

  const bySession = await query(
    `SELECT id FROM exam_candidate_registrations
     WHERE institution_id=? AND learner_id=? AND session_id=1 LIMIT 1`,
    [institutionId, lid]
  );
  if (bySession[0]?.id) return Number(bySession[0].id);

  if (DRY_RUN) return 0;
  const grade = standardizeGradeLabel(learner.grade) || learner.grade;
  const ins = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,1)`,
    [
      institutionId, batchId, lid, learner.learner_name || learner.full_name,
      learner.admission_number || "", grade, learner.stream || "", "registered"
    ]
  );
  return Number(ins.insertId);
}

async function upsertModMark(institutionId, batchId, learnerId, la, val, code) {
  if (DRY_RUN) return;
  await query(
    `INSERT INTO exam_marks_records
      (institution_id, batch_id, learner_id, learning_area, marks, special_code, entered_by, status)
     VALUES (?,?,?,?,?,?,?, 'entered')
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code),
       status='entered', updated_at=NOW()`,
    [institutionId, batchId, learnerId, la, code ? null : val, code || null, USER_ID]
  );
}

async function relinkHeadStart() {
  const { id: batchId, number, label } = BATCHES.hs;
  console.log(`\n=== Head Start (batch ${batchId}) — ${label} ===`);
  const before = await countMarks(batchId);
  console.log("Before:", before);

  const modRows = await wf.listModeration(query, JOEL, batchId, { skipCache: true });
  let json = modRows[0]?.marks_json;
  if (typeof json === "string") {
    try { json = JSON.parse(json); } catch { json = null; }
  }
  const learners = json?.learners || [];
  if (!learners.length) throw new Error(`No moderation learners for batch ${number}`);

  let marksWritten = 0;
  let regs = 0;
  for (const l of learners) {
    const lid = Number(l.learner_id || l.id);
    if (!lid) continue;
    await ensureReg(JOEL, batchId, l);
    regs += 1;
    const subjects = l.subjects || l.marks || {};
    for (const [la, sub] of Object.entries(subjects)) {
      if (!la) continue;
      const code = String(sub?.special_code || sub?.display || "").toUpperCase();
      if (code === "X" || code === "Y") {
        await upsertModMark(JOEL, batchId, lid, la, null, code);
        marksWritten += 1;
        continue;
      }
      const n = Number(sub?.marks ?? sub);
      if (Number.isFinite(n)) {
        await upsertModMark(JOEL, batchId, lid, la, n, null);
        marksWritten += 1;
      }
    }
  }

  if (!DRY_RUN) {
    await cacheService.delPrefix("exam_moderation").catch(() => null);
  }

  const after = DRY_RUN ? before : await countMarks(batchId);
  return { batch: number, batch_id: batchId, dry_run: DRY_RUN, moderation_learners: learners.length, regs, mark_cells: marksWritten, before, after };
}

async function relinkTerm1() {
  const { id: batchId, number, label } = BATCHES.t1;
  console.log(`\n=== Term 1 End Term (batch ${batchId}) — ${label} ===`);
  if (!fs.existsSync(TERM1_JSON)) throw new Error(`Missing ${TERM1_JSON}`);
  const before = await countMarks(batchId);
  console.log("Before:", before);

  if (DRY_RUN) {
    const parsed = JSON.parse(fs.readFileSync(TERM1_JSON, "utf8"));
    let learners = 0;
    for (const payload of Object.values(parsed.grades || {})) {
      learners += (payload.learners || []).length;
    }
    return {
      batch: number, batch_id: batchId, dry_run: true, source: TERM1_JSON,
      parsed_learners: learners, before, after: before
    };
  }

  const parsed = JSON.parse(fs.readFileSync(TERM1_JSON, "utf8"));
  const summary = await resyncEndTermToExistingBatch(parsed, {
    institution_id: JOEL,
    batch_id: batchId,
    actor_user_id: USER_ID
  });
  const after = await countMarks(batchId);
  return { ...summary, before, after };
}

function relinkMidTerm() {
  const { number } = BATCHES.mt;
  console.log(`\n=== Mid Term (batch ${BATCHES.mt.id}) — ${BATCHES.mt.label} ===`);
  if (!fs.existsSync(MT_CSV)) throw new Error(`Missing ${MT_CSV}`);

  const args = [
    path.join(__dirname, "reconcile-csv-marks-joel.js"),
    "--batch", number,
    "--csv", MT_CSV
  ];
  if (DRY_RUN) args.push("--dry-run");

  const result = spawnSync(process.execPath, args, {
    cwd: path.join(__dirname, ".."),
    encoding: "utf8",
    stdio: "pipe"
  });
  if (result.stdout) console.log(result.stdout.slice(-4000));
  if (result.stderr) console.error(result.stderr.slice(-2000));
  if (result.status !== 0 && !DRY_RUN) {
    throw new Error(`reconcile-csv-marks-joel failed (exit ${result.status})`);
  }
  if (result.status !== 0 && DRY_RUN) {
    console.log("[IMIS] reconcile dry-run reported gaps (expected before apply)");
  }
  return { batch: number, batch_id: BATCHES.mt.id, dry_run: DRY_RUN, delegated: "reconcile-csv-marks-joel.js", exit_code: result.status };
}

async function printFinalAudit() {
  console.log("\n=== POST-RELINK AUDIT (Joel) ===");
  for (const [key, b] of Object.entries(BATCHES)) {
    const c = await countMarks(b.id);
    const mod = await query(
      `SELECT CHAR_LENGTH(COALESCE(marks_json,'')) len FROM exam_moderation_batches
       WHERE institution_id=? AND batch_id=? LIMIT 1`,
      [JOEL, b.id]
    );
    console.log(JSON.stringify({
      key, batch_id: b.id, batch_number: b.number, marks: c.marks, learners: c.learners,
      moderation_bytes: Number(mod[0]?.len || 0), skipped: key === "et2"
    }));
  }
  const w = await query(
    `SELECT batch_id, COUNT(*) n FROM exam_marks_records WHERE institution_id=4 GROUP BY batch_id`
  );
  console.log("Wanyama marks (unchanged):", w);
}

async function main() {
  if (!DRY_RUN && !APPLY) {
    console.error("Specify --dry-run or --apply");
    process.exit(1);
  }

  console.log(`[IMIS] Joel marks re-link ${DRY_RUN ? "(DRY RUN)" : "(APPLY)"}`);
  const report = { at: new Date().toISOString(), dry_run: DRY_RUN, steps: {} };

  if (shouldRun("t1")) report.steps.t1 = await relinkTerm1();
  if (shouldRun("hs")) report.steps.hs = await relinkHeadStart();
  if (shouldRun("mt")) report.steps.mt = await relinkMidTerm();

  await printFinalAudit();

  const outPath = path.join(__dirname, "data", "joel-marks-relink-report.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`\nReport: ${outPath}`);
}

main().catch((err) => {
  console.error("[IMIS] Re-link failed:", err.message || err);
  process.exit(1);
});
