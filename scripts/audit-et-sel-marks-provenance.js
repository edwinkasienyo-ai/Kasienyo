#!/usr/bin/env node
"use strict";

/**
 * Audit Joel Omino ET-SEL batch marks: grade/stream/LA coverage, uploader, timestamps.
 * Optional --delete-la to remove marks for a learning area on a grade (dry-run default).
 *
 * Usage:
 *   node scripts/audit-et-sel-marks-provenance.js --batch-id=56
 *   node scripts/audit-et-sel-marks-provenance.js --batch-id=56 --grade=8 --la="Pre-Technical Studies"
 *   node scripts/audit-et-sel-marks-provenance.js --batch-id=56 --grade=8 --la="Pre-Technical Studies" --apply
 */

require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

function arg(name) {
  const hit = process.argv.find((a) => a === name || a.startsWith(`${name}=`));
  if (!hit) return null;
  if (hit.includes("=")) return hit.split("=").slice(1).join("=");
  const i = process.argv.indexOf(hit);
  return process.argv[i + 1] ?? null;
}

const BATCH_ID = Number(arg("--batch-id") || arg("--batch") || 56);
const GRADE_FILTER = arg("--grade") || "";
const LA_FILTER = arg("--la") || "";
const APPLY = process.argv.includes("--apply");

function gradeMatchSql(alias, gradeNum) {
  return `(
    ${alias}.form_name LIKE '%${gradeNum}%' OR ${alias}.grade LIKE '%Grade ${gradeNum}%' OR ${alias}.grade LIKE '% ${gradeNum}'
  )`;
}

async function main() {
  const [batch] = await query(
    `SELECT id, batch_number, term, exam_session, status, created_at
     FROM exam_batch_numbers WHERE institution_id=? AND id=? LIMIT 1`,
    [JOEL_INST, BATCH_ID]
  );
  if (!batch) {
    console.error("Batch not found:", BATCH_ID);
    process.exit(1);
  }
  console.log(`\n=== Batch #${batch.id} ${batch.batch_number} (${batch.exam_session} ${batch.term}) status=${batch.status} ===\n`);

  const gradeCond = GRADE_FILTER
    ? `AND ${gradeMatchSql("l", GRADE_FILTER)}`
    : "";

  const laSummary = await query(
    `SELECT COALESCE(NULLIF(TRIM(l.form_name), ''), NULLIF(TRIM(l.grade), ''), '—') AS register_grade,
            m.learning_area,
            COUNT(DISTINCT m.learner_id) AS learners,
            COUNT(*) AS mark_rows,
            MIN(m.created_at) AS first_at,
            MAX(m.updated_at) AS last_at,
            COUNT(DISTINCT m.entered_by) AS uploaders
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id = ? AND m.batch_id = ? ${gradeCond}
     GROUP BY register_grade, m.learning_area
     ORDER BY register_grade DESC, learners DESC`,
    [JOEL_INST, BATCH_ID]
  );

  console.log("Grade × Learning area coverage:");
  let curGrade = null;
  for (const row of laSummary) {
    if (row.register_grade !== curGrade) {
      curGrade = row.register_grade;
      console.log(`\n--- ${curGrade} ---`);
    }
    console.log(
      `  ${row.learning_area}: ${row.learners} learners, ${row.mark_rows} rows, `
      + `uploaders=${row.uploaders}, first=${row.first_at}, last=${row.last_at}`
    );
  }

  const uploaderBreakdown = await query(
    `SELECT COALESCE(u.full_name, CONCAT('user#', m.entered_by), 'system') AS uploader,
            m.entered_by,
            COUNT(*) AS mark_rows,
            MIN(m.created_at) AS first_at,
            MAX(m.updated_at) AS last_at
     FROM exam_marks_records m
     LEFT JOIN users u ON u.id = m.entered_by
     WHERE m.institution_id = ? AND m.batch_id = ?
     GROUP BY m.entered_by, uploader
     ORDER BY mark_rows DESC`,
    [JOEL_INST, BATCH_ID]
  );
  console.log("\n=== Uploaders (batch-wide) ===");
  uploaderBreakdown.forEach((r) => {
    console.log(`  ${r.uploader} (id=${r.entered_by ?? "—"}): ${r.mark_rows} rows, ${r.first_at} → ${r.last_at}`);
  });

  const crossBatch = await query(
    `SELECT b.id AS other_batch_id, b.batch_number,
            COUNT(DISTINCT m.learner_id) AS learners,
            COUNT(*) AS mark_rows
     FROM exam_marks_records m
     JOIN exam_batch_numbers b ON b.id = m.batch_id AND b.institution_id = m.institution_id
     WHERE m.institution_id = ? AND m.batch_id != ?
     GROUP BY b.id, b.batch_number
     HAVING mark_rows > 0
     ORDER BY mark_rows DESC
     LIMIT 15`,
    [JOEL_INST, BATCH_ID]
  );
  console.log("\n=== Other batches with marks (isolation check) ===");
  crossBatch.forEach((r) => console.log(`  #${r.other_batch_id} ${r.batch_number}: ${r.learners} learners, ${r.mark_rows} rows`));

  if (LA_FILTER) {
    const laCond = `AND m.learning_area = ?`;
    const laParams = [JOEL_INST, BATCH_ID, LA_FILTER];
    let laGradeCond = "";
    if (GRADE_FILTER) {
      laGradeCond = `AND ${gradeMatchSql("l", GRADE_FILTER)}`;
    }
    const toDelete = await query(
      `SELECT m.id, m.learner_id, l.full_name, l.stream,
              COALESCE(l.form_name, l.grade) AS register_grade,
              m.marks, m.special_code, m.created_at, m.entered_by
       FROM exam_marks_records m
       JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       WHERE m.institution_id = ? AND m.batch_id = ? ${laCond} ${laGradeCond}
       ORDER BY l.stream, l.full_name
       LIMIT 20`,
      laParams
    );
    const [{ c: deleteCount }] = await query(
      `SELECT COUNT(*) AS c FROM exam_marks_records m
       JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       WHERE m.institution_id = ? AND m.batch_id = ? ${laCond} ${laGradeCond}`,
      laParams
    );
    console.log(`\n=== Target delete: grade=${GRADE_FILTER || "all"} LA="${LA_FILTER}" → ${deleteCount} rows ===`);
    toDelete.slice(0, 10).forEach((r) => {
      console.log(`  ${r.register_grade} ${r.stream} ${r.full_name}: ${r.marks ?? r.special_code} (${r.created_at})`);
    });
    if (deleteCount > 10) console.log(`  ... and ${deleteCount - 10} more`);

    if (APPLY && deleteCount > 0) {
      const res = await query(
        `DELETE m FROM exam_marks_records m
         JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
         WHERE m.institution_id = ? AND m.batch_id = ? ${laCond} ${laGradeCond}`,
        laParams
      );
      console.log(`\nDeleted ${res.affectedRows ?? deleteCount} mark rows.`);
    } else if (deleteCount > 0) {
      console.log("\nDry-run only — pass --apply to delete.");
    }
  }

  const totals = await query(
    `SELECT COUNT(DISTINCT learner_id) learners, COUNT(*) mark_rows
     FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [JOEL_INST, BATCH_ID]
  );
  console.log(`\n=== Totals batch #${BATCH_ID}: ${totals[0].learners} learners, ${totals[0].mark_rows} mark rows ===`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
