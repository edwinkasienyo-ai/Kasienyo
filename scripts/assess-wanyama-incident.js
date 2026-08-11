#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const { execSync } = require("child_process");
const { query } = require("../src/config/db");

(async () => {
  const report = { assessed_at: new Date().toISOString(), steps: {} };

  try {
    const backups = execSync("ls -lah /var/www/imis/backups 2>/dev/null | tail -20", { encoding: "utf8" });
    report.steps.backups = backups.trim().split("\n");
  } catch (e) {
    report.steps.backups = { error: e.message };
  }

  try {
    const binlog = execSync("mysql -N -e \"SHOW VARIABLES LIKE 'log_bin'; SHOW BINARY LOGS;\" 2>/dev/null", { encoding: "utf8" });
    report.steps.binlog = binlog.trim();
  } catch (e) {
    report.steps.binlog = { error: e.message };
  }

  const counts = await query(
    `SELECT
      (SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=4) g4_marks,
      (SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=3) g3_marks,
      (SELECT COUNT(*) FROM users WHERE institution_id=4) g4_users,
      (SELECT COUNT(*) FROM users WHERE institution_id=4 AND (email IS NULL OR email='')) g4_no_email,
      (SELECT COUNT(*) FROM learners WHERE institution_id=4) g4_learners,
      (SELECT COUNT(*) FROM exam_batch_numbers WHERE institution_id=4) g4_batches`
  );
  report.steps.current_counts = counts[0];

  const recentAudit = await query(
    `SELECT action, COUNT(*) n FROM audit_logs WHERE institution_id=4 GROUP BY action ORDER BY n DESC LIMIT 10`
  ).catch(() => []);
  report.steps.audit_sample = recentAudit;

  process.stdout.write(JSON.stringify(report, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
