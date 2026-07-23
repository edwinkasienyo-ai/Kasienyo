#!/usr/bin/env node
"use strict";
/**
 * Audit + correct structured composite totals for the active batch (Mode B only).
 * Step 3 of THE-IMIS composite fix directive.
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const fs = require("fs");
const path = require("path");
const { query, pool } = require("../src/config/db");
const {
  getColumnGroups,
  getCompositeEntryConfig,
  reconcileJoelCompositeMarksInMap,
  sumComponentParts,
  compositeGroupTotalOnly
} = require("../src/services/joelOminoLearningAreaGroups");

const DRY_RUN = process.argv.includes("--dry-run");
const INSTITUTION_ID = Number(process.env.AUDIT_INSTITUTION_ID || process.argv.find((a) => a.startsWith("--inst="))?.split("=")[1] || 0);

async function getActiveBatch(institutionId) {
  const rows = await query(
    `SELECT id, batch_number, grade, exam_session FROM exam_batch_numbers
     WHERE institution_id = ?
     ORDER BY id DESC LIMIT 1`,
    [institutionId]
  );
  return rows[0] || null;
}

function buildCompositeTargets(grade) {
  const targets = [];
  getColumnGroups(grade).forEach((group) => {
    if (group.single) return;
    const totalComp = group.components.find((c) => c.total);
    if (!totalComp?.entryLa) return;
    const partComps = group.components.filter((c) => !c.total);
    targets.push({ group, totalComp, partComps, parentLa: group.parentLa });
  });
  const n = Number(String(grade).replace(/\D/g, "")) || 0;
  if (n >= 7) {
    ["English", "Kiswahili", "English/KSL", "Kiswahili/KSL", "Integrated Science"].forEach((la) => {
      const cfg = getCompositeEntryConfig(la, grade);
      if (!cfg?.components?.length) return;
      const totalComp = cfg.components.find((c) => c.total);
      const partComps = cfg.components.filter((c) => !c.total);
      if (!totalComp?.entryLa) return;
      targets.push({ group: null, totalComp, partComps, parentLa: la, cfg });
    });
  }
  return targets;
}

function computeCorrectTotal(marksMap, target, grade) {
  if (target.group && compositeGroupTotalOnly(marksMap, target.group, grade)) return null;
  const resolved = {};
  target.partComps.forEach((c) => {
    const la = c.entryLa || (c.subjects || [])[0];
    const v = marksMap[la];
    if (typeof v === "number" && !Number.isNaN(v)) resolved[c.key] = v;
  });
  const present = Object.keys(resolved).length;
  if (!present) return null;
  return sumComponentParts(target.totalComp, resolved, grade);
}

(async () => {
  const instId = INSTITUTION_ID || Number(process.argv[2] || 0);
  if (!instId) {
    console.error("Usage: node scripts/audit-fix-composite-totals-active-batch.js [--dry-run] [--inst=ID] [institution_id]");
    process.exit(1);
  }

  const batch = await getActiveBatch(instId);
  if (!batch) {
    console.error("No active batch for institution", instId);
    process.exit(1);
  }
  console.log(`Active batch: ${batch.batch_number} (id=${batch.id})`);

  const backupPath = path.join(__dirname, `../reports/composite-audit-backup-${batch.id}-${Date.now()}.json`);
  const marks = await query(
    `SELECT id, learner_id, learning_area, marks, special_code, grade, stream
     FROM exam_marks_records WHERE institution_id = ? AND batch_id = ?`,
    [instId, batch.id]
  );
  fs.mkdirSync(path.dirname(backupPath), { recursive: true });
  fs.writeFileSync(backupPath, JSON.stringify(marks, null, 2));
  console.log(`Backup: ${backupPath} (${marks.length} rows)`);

  const learners = new Map();
  marks.forEach((r) => {
    const key = `${r.learner_id}|${r.grade || batch.grade || ""}`;
    if (!learners.has(key)) learners.set(key, { learnerId: r.learner_id, grade: r.grade || batch.grade, map: {} });
    const entry = learners.get(key);
    const code = String(r.special_code || "").toUpperCase();
    if (code === "X" || code === "Y") entry.map[r.learning_area] = code;
    else if (r.marks != null && r.marks !== "") entry.map[r.learning_area] = Number(r.marks);
  });

  const corrections = [];
  const samples = [];

  for (const [, { learnerId, grade, map }] of learners) {
    const targets = buildCompositeTargets(grade);
    for (const target of targets) {
      const totalLa = target.totalComp.entryLa;
      const correct = computeCorrectTotal(map, target, grade);
      if (correct == null) continue;
      const stored = map[totalLa];
      if (typeof stored !== "number") continue;
      if (Math.abs(stored - correct) < 0.05) continue;
      const row = {
        learner_id: learnerId,
        grade,
        parent_la: target.parentLa,
        total_la: totalLa,
        before: stored,
        after: correct,
        parts: target.partComps.map((c) => ({
          la: c.entryLa,
          val: map[c.entryLa]
        }))
      };
      corrections.push(row);
      if (samples.length < 8) samples.push(row);
    }
  }

  console.log(`\nDetection: ${corrections.length} incorrect composite total(s)`);
  samples.forEach((s) => {
    console.log(`  learner=${s.learner_id} ${s.parent_la} ${s.total_la}: ${s.before} → ${s.after}`, s.parts);
  });

  if (DRY_RUN) {
    console.log("\nDRY RUN — no updates applied");
    process.exit(0);
  }

  if (!corrections.length) {
    console.log("Nothing to correct");
    process.exit(0);
  }

  const logPath = path.join(__dirname, `../reports/composite-audit-corrections-${batch.id}-${Date.now()}.json`);
  await query("START TRANSACTION");
  try {
    for (const c of corrections) {
      await query(
        `UPDATE exam_marks_records SET marks = ?, updated_at = NOW()
         WHERE institution_id = ? AND batch_id = ? AND learner_id = ? AND learning_area = ?`,
        [c.after, instId, batch.id, c.learner_id, c.total_la]
      );
    }
    await query("COMMIT");
    fs.writeFileSync(logPath, JSON.stringify(corrections, null, 2));
    console.log(`\nCorrected ${corrections.length} row(s). Audit log: ${logPath}`);
  } catch (err) {
    await query("ROLLBACK");
    throw err;
  } finally {
    await pool.end();
  }
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
