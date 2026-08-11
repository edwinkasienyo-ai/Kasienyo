#!/usr/bin/env node
"use strict";
/** Deactivate G9 Active learners with zero marks on batch #56 when same-stream canonical has marks. */
require("dotenv").config();
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JOEL = 3;
const BATCH = 56;
const DRY = process.argv.includes("--dry-run");

(async () => {
  const rows = await query(
    `SELECT l.id, l.full_name, l.stream, l.admission_number,
            (SELECT COUNT(*) FROM exam_marks_records m WHERE m.learner_id=l.id AND m.batch_id=? AND m.institution_id=?) AS mark_count
     FROM learners l
     WHERE l.institution_id=? AND l.grade='Grade 9' AND l.status='Active'
     ORDER BY l.stream, l.full_name`,
    [BATCH, JOEL, JOEL]
  );
  const withMarks = rows.filter((r) => Number(r.mark_count) > 0);
  const noMarks = rows.filter((r) => Number(r.mark_count) === 0);
  let deactivated = 0;

  for (const nm of noMarks) {
    const n = normalizeName(nm.full_name);
    const canonical = withMarks.find((c) =>
      String(c.stream).toLowerCase() === String(nm.stream).toLowerCase()
      && normalizeName(c.full_name) === n
    );
    if (canonical) {
      console.log(`  DUP no-marks ${nm.full_name} (#${nm.id}) — canonical #${canonical.id} has marks`);
      if (!DRY) {
        await query(`UPDATE learners SET status='Inactive', updated_at=NOW() WHERE id=? AND institution_id=?`, [nm.id, JOEL]);
      }
      deactivated += 1;
      continue;
    }
    // LIN-2188xx auto-import rows with no marks are likely spurious dupes
    if (/LIN-2188/i.test(String(nm.admission_number || ""))) {
      console.log(`  INACTIVE spurious ${nm.full_name} (#${nm.id}) ${nm.admission_number}`);
      if (!DRY) {
        await query(`UPDATE learners SET status='Inactive', updated_at=NOW() WHERE id=? AND institution_id=?`, [nm.id, JOEL]);
      }
      deactivated += 1;
    }
  }

  const after = await query(
    `SELECT stream, COUNT(*) n FROM learners WHERE institution_id=? AND grade='Grade 9' AND status='Active' GROUP BY stream`,
    [JOEL]
  );
  console.log(`\n[prune] Deactivated ${deactivated}${DRY ? " (dry-run)" : ""}`);
  console.log("[prune] Active by stream:", after);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
