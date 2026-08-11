#!/usr/bin/env node
"use strict";
/**
 * Safe cleanup for Joel Omino exam data — duplicate moderation rows and inactive G9 dupes.
 * Does NOT delete mark rows on active batches; merges dupes onto canonical learners first.
 *
 * Usage: node scripts/vps-exam-safe-cleanup.js [--dry-run] [--inst=3]
 */
require("dotenv").config();
const { query } = require("../src/config/db");

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const INST = Number((args.find((a) => a.startsWith("--inst=")) || "--inst=3").split("=")[1]);

async function main() {
  console.log(`=== Exam safe cleanup inst=${INST} dry=${DRY} ===`);

  const dupGroups = await query(
    `SELECT batch_id, COUNT(*) c, GROUP_CONCAT(id ORDER BY updated_at DESC, id DESC) ids
     FROM exam_moderation_batches WHERE institution_id=?
     GROUP BY batch_id HAVING c > 1`,
    [INST]
  );
  console.log(`Duplicate moderation batch groups: ${dupGroups.length}`);
  let modDeleted = 0;
  for (const g of dupGroups) {
    const ids = String(g.ids || "").split(",").map(Number).filter(Boolean);
    const keep = ids[0];
    const drop = ids.slice(1);
    console.log(`  batch_id=${g.batch_id}: keep #${keep}, remove [${drop.join(",")}]`);
    if (!DRY && drop.length) {
      await query(`DELETE FROM exam_moderation_batches WHERE id IN (${drop.map(() => "?").join(",")}) AND institution_id=?`, [...drop, INST]);
      modDeleted += drop.length;
    }
  }

  const jocDupes = await query(
    `SELECT id, admission_number, full_name, stream FROM learners
     WHERE institution_id=? AND status='Active' AND grade='Grade 9' AND admission_number LIKE 'JOC/G9/%'`,
    [INST]
  );
  console.log(`\nActive JOC/G9 duplicate learners: ${jocDupes.length}`);
  let dupesDeactivated = 0;
  for (const d of jocDupes) {
    const marks = (await query(
      `SELECT COUNT(*) c FROM exam_marks_records WHERE institution_id=? AND learner_id=?`,
      [INST, d.id]
    ))[0].c;
    if (marks > 0) {
      console.log(`  SKIP ${d.admission_number} (${d.full_name}) — ${marks} mark rows (run merge script first)`);
      continue;
    }
    console.log(`  DEACTIVATE ${d.admission_number} (${d.full_name}) — no marks`);
    if (!DRY) {
      await query(`UPDATE learners SET status='Inactive', updated_at=NOW() WHERE id=? AND institution_id=?`, [d.id, INST]);
      dupesDeactivated += 1;
    }
  }

  const staleAuth = await query(
    `SELECT id, batch_id, entry_start, entry_end FROM exam_entry_authorizations
     WHERE institution_id=? AND entry_end IS NOT NULL AND entry_end < DATE_SUB(NOW(), INTERVAL 180 DAY)
     ORDER BY entry_end DESC LIMIT 20`,
    [INST]
  );
  console.log(`\nEntry auth rows older than 180 days (informational): ${staleAuth.length}`);

  console.log(`\n=== Summary ===`);
  console.log(`Moderation duplicates removed: ${modDeleted}`);
  console.log(`JOC/G9 dupes deactivated (no marks): ${dupesDeactivated}`);
  if (DRY) console.log("(dry-run — no changes written)");
}

main().catch((e) => { console.error(e); process.exit(1); });
