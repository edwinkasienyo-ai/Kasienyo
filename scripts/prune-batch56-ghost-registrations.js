#!/usr/bin/env node
"use strict";
/** Remove batch 56 registrations for duplicate G9 ghosts with zero marks when canonical learner has marks. */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JOEL = 3;
const BATCH = 56;
const APPLY = process.argv.includes("--apply");
const AUTH_PATH = path.join(__dirname, "..", "public", "data", "g9-master-register-authority.json");

async function main() {
  let authIds = new Set();
  if (fs.existsSync(AUTH_PATH)) {
    const auth = JSON.parse(fs.readFileSync(AUTH_PATH, "utf8"));
    (auth.learners || auth.register || []).forEach((l) => {
      if (l.learner_id) authIds.add(Number(l.learner_id));
      if (l.id) authIds.add(Number(l.id));
    });
  }

  const missing = await query(
    `SELECT r.id AS reg_id, r.learner_id, l.full_name, l.grade, l.stream, l.admission_number
     FROM exam_candidate_registrations r
     INNER JOIN learners l ON l.id=r.learner_id AND l.institution_id=r.institution_id
     LEFT JOIN (
       SELECT learner_id, COUNT(*) AS c FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? GROUP BY learner_id
     ) mc ON mc.learner_id=r.learner_id
     WHERE r.institution_id=? AND r.batch_id=? AND COALESCE(mc.c,0)=0`,
    [JOEL, BATCH, JOEL, BATCH]
  );

  const withMarks = await query(
    `SELECT DISTINCT l.id, l.full_name, l.grade, l.stream
     FROM exam_marks_records m
     INNER JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=?`,
    [JOEL, BATCH]
  );

  let removed = 0;
  let deactivated = 0;
  for (const row of missing) {
    const n = normalizeName(row.full_name);
    const isG9Ghost =
      row.grade === "Grade 9"
      && (authIds.size === 0 || !authIds.has(Number(row.learner_id)))
      && (/LIN-2188/i.test(String(row.admission_number || ""))
        || /irreg/i.test(String(row.full_name || ""))
        || withMarks.some(
          (c) =>
            c.grade === row.grade
            && String(c.stream).toLowerCase() === String(row.stream).toLowerCase()
            && normalizeName(c.full_name) === n
        ));

    if (!isG9Ghost && row.grade !== "Grade 9") {
      console.log(`  keep (non-G9 ghost): ${row.full_name} id ${row.learner_id}`);
      continue;
    }
    if (!isG9Ghost) continue;

    console.log(`  prune reg ${row.reg_id} ${row.full_name} (#${row.learner_id})`);
    if (APPLY) {
      await query(`DELETE FROM exam_candidate_registrations WHERE id=? AND institution_id=?`, [row.reg_id, JOEL]);
      await query(`UPDATE learners SET status='Inactive', updated_at=NOW() WHERE id=? AND institution_id=?`, [
        row.learner_id,
        JOEL
      ]);
    }
    removed += 1;
    deactivated += 1;
  }

  const [after] = await query(
    `SELECT COUNT(*) reg, (SELECT COUNT(DISTINCT learner_id) FROM exam_marks_records WHERE institution_id=? AND batch_id=?) wm
     FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=?`,
    [JOEL, BATCH, JOEL, BATCH]
  );
  console.log(`\nPruned ${removed} ghost registrations${APPLY ? "" : " (dry-run)"}`);
  console.log(`Batch 56: ${after.reg} registrations, ${after.wm} with marks`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
