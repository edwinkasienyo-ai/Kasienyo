#!/usr/bin/env node
"use strict";
/**
 * Tier 1 pre-migration checks — run BEFORE sql/migrations/028_tier1_exam_remediation.sql
 * Phase 0: take a full mysqldump backup before applying Tier 1 schema changes.
 */
require("dotenv").config();
const { query, activePort } = require("../src/config/db");

(async () => {
  const report = {
    phase0_backup_required: true,
    db_host: process.env.DB_HOST || process.env.DATABASE_HOST || "127.0.0.1",
    db_port_requested: process.env.DB_PORT || "3306",
    db_active_port: activePort,
    timestamp: new Date().toISOString()
  };

  report.exam_merit_duplicate_groups = await query(`
    SELECT institution_id, batch_id, grade, COUNT(*) AS cnt
    FROM exam_merit_lists
    GROUP BY institution_id, batch_id, grade
    HAVING cnt > 1
    ORDER BY cnt DESC
    LIMIT 50
  `).catch((e) => ({ error: e.message }));

  if (Array.isArray(report.exam_merit_duplicate_groups)) {
    report.exam_merit_dup_group_count = report.exam_merit_duplicate_groups.length;
    report.exam_merit_dup_extra_rows = report.exam_merit_duplicate_groups.reduce(
      (a, r) => a + Math.max(0, Number(r.cnt) - 1),
      0
    );
  }

  report.legacy_table_counts = {
    exam_marks: (await query("SELECT COUNT(*) AS cnt FROM exam_marks").catch(() => [{ cnt: 0 }]))[0]?.cnt,
    mark_moderation_log: (await query("SELECT COUNT(*) AS cnt FROM mark_moderation_log").catch(() => [{ cnt: 0 }]))[0]?.cnt,
    mark_verification: (await query("SELECT COUNT(*) AS cnt FROM mark_verification").catch(() => [{ cnt: 0 }]))[0]?.cnt
  };

  report.orphan_exam_marks_no_records = (await query(`
    SELECT COUNT(*) AS cnt FROM exam_marks em
    WHERE NOT EXISTS (
      SELECT 1 FROM exam_marks_records r
      WHERE r.institution_id = em.institution_id AND r.batch_id = em.batch_id
    )
  `).catch(() => [{ cnt: 0 }]))[0]?.cnt;

  report.orphan_moderation_log = (await query(`
    SELECT COUNT(*) AS cnt FROM mark_moderation_log ml
    WHERE NOT EXISTS (
      SELECT 1 FROM exam_moderation_batches mb
      WHERE mb.institution_id = ml.institution_id AND mb.batch_id = ml.batch_id
    )
  `).catch(() => [{ cnt: 0 }]))[0]?.cnt;

  report.orphan_mark_verification = (await query(`
    SELECT COUNT(*) AS cnt FROM mark_verification mv
    WHERE NOT EXISTS (
      SELECT 1 FROM exam_verification_records vr
      WHERE vr.institution_id = mv.institution_id AND vr.batch_id = mv.batch_id
    )
  `).catch(() => [{ cnt: 0 }]))[0]?.cnt;

  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
