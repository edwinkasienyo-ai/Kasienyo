#!/usr/bin/env node
"use strict";
/**
 * Authoritative Grade 9 reconcile for Joel Omino ET-SEL batch #56.
 * 1. PDF = base marks for all LAs (299 learners)
 * 2. Photo JSON waves = override specific LAs only
 * 3. Purges G9 marks on batch not in PDF roster
 *
 * Usage:
 *   node scripts/reconcile-g9-et-sel-authoritative.js --pdf="C:/path/MARKS  GRADES 9.pdf"
 *   node scripts/reconcile-g9-et-sel-authoritative.js --pdf=... --dry-run
 */

require("dotenv").config();
const { spawnSync } = require("child_process");
const path = require("path");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH_ID = 56;
const DEFAULT_PDF = path.join(process.env.USERPROFILE || "", "Downloads", "MARKS  GRADES 9.pdf");

function arg(name) {
  const hit = process.argv.find((a) => a.startsWith(`${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : null;
}

const pdfPath = arg("--pdf") || DEFAULT_PDF;
const dryRun = process.argv.includes("--dry-run");
const node = process.execPath;
const root = path.join(__dirname, "..");

function run(script, extraArgs = []) {
  const args = [path.join(__dirname, script), ...extraArgs];
  if (dryRun) args.push("--dry-run");
  console.log(`\n>> node ${path.basename(script)} ${extraArgs.join(" ")}${dryRun ? " --dry-run" : ""}`);
  const r = spawnSync(node, args, { cwd: root, stdio: "inherit", env: process.env });
  if (r.status !== 0) throw new Error(`${script} exited ${r.status}`);
}

async function purgeExtraG9() {
  const { query } = require("../src/config/db");
  const pdfRows = await query(
    `SELECT DISTINCT m.learner_id FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'
       AND JSON_UNQUOTE(JSON_EXTRACT(m.metadata_json,'$.source'))='import-g9-whole-school-pdf'`,
    [JOEL, BATCH_ID]
  );
  const allowed = new Set(pdfRows.map((r) => Number(r.learner_id)));
  const allG9 = await query(
    `SELECT DISTINCT m.learner_id, l.full_name FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
    [JOEL, BATCH_ID]
  );
  const extra = allG9.filter((r) => !allowed.has(Number(r.learner_id)));
  if (extra.length) {
    console.log(`\n[Purge] ${extra.length} G9 learners with marks but NOT in PDF roster:`);
    extra.slice(0, 15).forEach((r) => console.log(`  - ${r.full_name} (#${r.learner_id})`));
    if (!dryRun) {
      const ids = extra.map((r) => Number(r.learner_id));
      await query(
        `DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id IN (${ids.map(() => "?").join(",")})`,
        [JOEL, BATCH_ID, ...ids]
      );
      console.log(`[Purge] Deleted marks for ${ids.length} extra learners.`);
    }
  } else {
    console.log("\n[Purge] No extra G9 learners outside PDF roster.");
  }
}

(async () => {
  console.log(`=== G9 Authoritative Reconcile batch #${BATCH_ID} ${dryRun ? "(DRY-RUN)" : "(APPLY)"} ===`);
  console.log(`PDF: ${pdfPath}`);

  if (!dryRun) {
    const { query } = require("../src/config/db");
    const del = await query(
      `DELETE m FROM exam_marks_records m
       JOIN learners l ON l.id=m.learner_id AND l.institution_id=m.institution_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
      [JOEL, BATCH_ID]
    );
    console.log(`[Step 0] Cleared ${del.affectedRows ?? 0} existing G9 mark rows on batch #${BATCH_ID}.`);
  }

  run("import-g9-from-whole-school-pdf.js", [`--pdf=${pdfPath}`, "--skip-moderation"]);

  run("import-joel-handwritten-marks-batch83.js", ["--grade=Grade 9", "--skip-moderation", "--skip-audit"]);

  if (!dryRun) await purgeExtraG9();

  if (!dryRun) {
    run("vps-g9-process-moderation-batch56.js");
    const { query } = require("../src/config/db");
    const [cnt] = await query(
      `SELECT COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
      [JOEL, BATCH_ID]
    );
    console.log(`\n=== FINAL G9 batch #${BATCH_ID}: ${cnt.learners} learners, ${cnt.mark_rows} mark rows ===`);
  }
  console.log("\n=== DONE ===");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
