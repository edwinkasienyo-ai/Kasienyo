#!/usr/bin/env node
"use strict";

/**
 * Joel Omino — Grade 1 marks audit & restore across marks entry, moderation, merit list.
 * Usage:
 *   node scripts/audit-reconcile-grade1-joel-omino.js audit [batch_id]
 *   node scripts/audit-reconcile-grade1-joel-omino.js restore [batch_id]
 *   node scripts/audit-reconcile-grade1-joel-omino.js audit-all
 *   node scripts/audit-reconcile-grade1-joel-omino.js restore-all
 */

require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

async function joelBatches() {
  return query(
    `SELECT id, batch_number, grade, exam_session, term, academic_year, status
     FROM exam_batch_numbers
     WHERE institution_id=?
       AND (status IS NULL OR status NOT IN ('deleted'))
     ORDER BY id DESC
     LIMIT 50`,
    [JOEL_INST]
  ).catch(() => []);
}

async function pickBatchId(explicitId) {
  if (explicitId) return Number(explicitId);
  const rows = await joelBatches();
  const g1Batch = rows.find(
    (b) =>
      /grade\s*1/i.test(String(b.grade || "")) ||
      /-G1-|\/G1\/|-LP-1-/i.test(String(b.batch_number || ""))
  );
  if (g1Batch) return Number(g1Batch.id);
  const allBatch = rows.find((b) => /^all$/i.test(String(b.grade || "")));
  return Number((g1Batch || allBatch || rows[0])?.id || 0);
}

function printAudit(result) {
  console.log("\n=== Grade 1 Marks Audit ===");
  console.log(`Batch: ${result.batch_number} (#${result.batch_id})`);
  console.log("Counts:", JSON.stringify(result.counts, null, 2));
  if (result.missing_from_moderation?.length) {
    console.log(`Missing from moderation (${result.missing_from_moderation.length} learners):`, result.missing_from_moderation.slice(0, 20));
  }
  if (result.missing_from_merit?.length) {
    console.log(`Missing from merit (${result.missing_from_merit.length} learners):`, result.missing_from_merit.slice(0, 20));
  }
  if (result.not_on_nominal_roll?.length) {
    console.log(`Marks but not on nominal roll (${result.not_on_nominal_roll.length}):`, result.not_on_nominal_roll.slice(0, 20));
  }
  if (result.orphaned_marks?.length) {
    console.log(`Orphaned marks relinkable (${result.orphaned_marks.length}):`);
    result.orphaned_marks.slice(0, 10).forEach((r) => {
      console.log(`  - ${r.learner_name} (${r.learning_area}): ${r.marks}`);
    });
  }
  if (result.recommendations?.length) {
    console.log("Recommendations:");
    result.recommendations.forEach((r) => console.log(`  • ${r}`));
  }
}

async function main() {
  const mode = String(process.argv[2] || "audit").toLowerCase();
  const argBatch = process.argv[3] ? Number(process.argv[3]) : 0;

  if (mode === "audit-all" || mode === "restore-all") {
    const batches = await joelBatches();
    let exitCode = 0;
    for (const batch of batches) {
      const hasG1 =
        /grade\s*1/i.test(String(batch.grade || "")) ||
        /^all$/i.test(String(batch.grade || "")) ||
        /-G1-|\/G1\/|-LP-1-/i.test(String(batch.batch_number || ""));
      if (!hasG1) continue;
      console.log(`\n--- ${batch.batch_number} (id ${batch.id}) ---`);
      if (mode === "audit-all") {
        const audit = await wf.auditGrade1MarksReconciliation(query, JOEL_INST, batch.id);
        printAudit(audit);
        if (audit.missing_from_moderation?.length || audit.orphaned_marks?.length) exitCode = 1;
      } else {
        const restored = await wf.restoreGrade1MarksVisibility(query, JOEL_INST, batch.id, USER_ID, {
          reprocess_moderation: true,
          regenerate_merit: true
        });
        printAudit(restored);
        console.log(restored.message || "");
      }
    }
    process.exit(exitCode);
  }

  const batchId = await pickBatchId(argBatch);
  if (!batchId) {
    console.error("No batch found for Joel Omino institution.");
    process.exit(1);
  }

  if (mode === "restore" || mode === "fix") {
    const restored = await wf.restoreGrade1MarksVisibility(query, JOEL_INST, batchId, USER_ID, {
      reprocess_moderation: true,
      regenerate_merit: true
    });
    if (restored.error) {
      console.error(restored.error);
      process.exit(restored.status || 1);
    }
    printAudit(restored);
    console.log("\n", restored.message || "Restore complete.");
    process.exit(0);
  }

  const audit = await wf.auditGrade1MarksReconciliation(query, JOEL_INST, batchId);
  if (audit.error) {
    console.error(audit.error);
    process.exit(audit.status || 1);
  }
  printAudit(audit);
  const needsFix =
    (audit.missing_from_moderation || []).length ||
    (audit.orphaned_marks || []).length ||
    (audit.not_on_nominal_roll || []).length;
  process.exit(needsFix ? 1 : 0);
}

main().catch((err) => {
  console.error("[IMIS] Grade 1 audit failed:", err.message || err);
  process.exit(1);
});
