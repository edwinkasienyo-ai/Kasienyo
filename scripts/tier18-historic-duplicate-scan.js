#!/usr/bin/env node
"use strict";
/**
 * Tier 1.8 — scan historic marks for duplicate-looking / inconsistent entries.
 * Run BEFORE enabling double-entry prevention system-wide.
 */
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const report = {
    timestamp: new Date().toISOString(),
    duplicate_marks_records: await query(`
      SELECT institution_id, batch_id, learner_id, learning_area, COUNT(*) AS cnt,
             GROUP_CONCAT(id ORDER BY id) AS record_ids,
             GROUP_CONCAT(COALESCE(marks,'NULL') ORDER BY id) AS marks_vals
      FROM exam_marks_records
      GROUP BY institution_id, batch_id, learner_id, learning_area
      HAVING cnt > 1
      ORDER BY cnt DESC
      LIMIT 100
    `).catch((e) => ({ error: e.message })),
    legacy_exam_marks_without_records: await query(`
      SELECT em.institution_id, em.batch_id, em.learner_id, em.marks
      FROM exam_marks em
      WHERE NOT EXISTS (
        SELECT 1 FROM exam_marks_records r
        WHERE r.institution_id = em.institution_id AND r.batch_id = em.batch_id
          AND r.learner_id = em.learner_id
      )
      LIMIT 200
    `).catch((e) => ({ error: e.message })),
    already_entered_non_null_count: (await query(`
      SELECT COUNT(*) AS cnt FROM exam_marks_records
      WHERE marks IS NOT NULL AND marks <> ''
    `).catch(() => [{ cnt: 0 }]))[0]?.cnt,
    special_code_only_count: (await query(`
      SELECT COUNT(*) AS cnt FROM exam_marks_records
      WHERE (marks IS NULL OR marks = '') AND special_code IN ('X','Y','I')
    `).catch(() => [{ cnt: 0 }]))[0]?.cnt
  };

  if (Array.isArray(report.duplicate_marks_records)) {
    report.duplicate_group_count = report.duplicate_marks_records.length;
  }
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
