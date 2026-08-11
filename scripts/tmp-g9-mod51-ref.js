#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3;

(async () => {
  // Moderation batch 51 only (avoid sort memory on big JSON)
  const mod51 = await query(
    `SELECT id, batch_id, status, updated_at FROM exam_moderation_batches
     WHERE institution_id=? AND batch_id=51 ORDER BY id DESC LIMIT 1`,
    [JOEL]
  );
  console.log("Moderation batch 51:", mod51[0]);

  // G9 coverage on batch 51 by stream (reference)
  for (const stream of ["Blue", "Orange", "Violet", "Yellow"]) {
    const roll = await query(
      `SELECT COUNT(*) c FROM learners WHERE institution_id=? AND grade='Grade 9' AND stream=? AND status='Active'`,
      [JOEL, stream]
    );
    const las = await query(
      `SELECT COUNT(DISTINCT m.learning_area) c FROM exam_marks_records m
       JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=51 AND l.grade='Grade 9' AND l.stream=?`,
      [JOEL, stream]
    );
    const learners = await query(
      `SELECT COUNT(DISTINCT m.learner_id) c FROM exam_marks_records m
       JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=51 AND l.grade='Grade 9' AND l.stream=?`,
      [JOEL, stream]
    );
    console.log(`MT #51 G9 ${stream}: roll=${roll[0].c} learners_marked=${learners[0].c} distinct_LAs=${las[0].c}`);
  }

  // Audit trail for G9 mark saves on batch 56
  const audit = await query(
    `SELECT action, entity_type, entity_id, created_at, LEFT(details, 120) details
     FROM audit_logs
     WHERE institution_id=? AND created_at >= '2026-07-20'
       AND (action LIKE '%MARK%' OR action LIKE '%EXAM_WF%')
     ORDER BY created_at DESC LIMIT 30`,
    [JOEL]
  ).catch(() => []);
  console.log("\nRecent mark-related audit logs:", audit.length);
  audit.slice(0, 15).forEach((a) => console.log(`  ${a.created_at} ${a.action} ${a.details || ""}`));

  // Entry trail if table exists
  const tables = await query(`SHOW TABLES LIKE '%entry%trail%'`);
  console.log("\nEntry trail tables:", tables.map((t) => Object.values(t)[0]));

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
