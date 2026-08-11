#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { execSync } = require("child_process");
const { query } = require("../src/config/db");

(async () => {
  const out = { ts: new Date().toISOString() };

  try {
    out.binlog = execSync("mysql -N -e \"SHOW VARIABLES LIKE 'log_bin'; SHOW BINARY LOGS;\" 2>&1", { encoding: "utf8" });
  } catch (e) { out.binlog = e.message; }

  try {
    out.backups = execSync("find /var/www/imis/backups /var/backups /root -maxdepth 3 -type f \\( -name '*.sql' -o -name '*.sql.gz' -o -name '*wanyama*' -o -name '*dump*' \\) 2>/dev/null | head -40", { encoding: "utf8" });
  } catch (e) { out.backups = e.message; }

  out.current = await query(
    `SELECT
      (SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=4) marks,
      (SELECT COUNT(*) FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id WHERE m.institution_id=4 AND l.grade='Grade 7') g7,
      (SELECT COUNT(*) FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id WHERE m.institution_id=4 AND l.grade='Grade 8') g8,
      (SELECT COUNT(*) FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id WHERE m.institution_id=4 AND l.grade='Grade 9') g9,
      (SELECT COUNT(*) FROM learners WHERE institution_id=4 AND grade='Grade 7') g7_learners,
      (SELECT COUNT(*) FROM learners WHERE institution_id=4 AND grade='Grade 8') g8_learners,
      (SELECT COUNT(*) FROM users WHERE institution_id=4) users,
      (SELECT COUNT(*) FROM users WHERE institution_id=4 AND (email IS NULL OR email='')) no_email`
  );

  try {
    out.orphan = await query(
      `SELECT m.institution_id, i.institution_name, COUNT(*) n
       FROM exam_marks_records m
       JOIN learners l ON l.id=m.learner_id AND l.institution_id=4
       WHERE m.institution_id<>4
       GROUP BY m.institution_id, i.institution_name`,
      []
    );
  } catch (_) {}

  try {
    out.orphan = await query(
      `SELECT m.institution_id, COUNT(*) n FROM exam_marks_records m
       JOIN learners l ON l.id=m.learner_id AND l.institution_id=4
       WHERE m.institution_id<>4 GROUP BY m.institution_id`
    );
  } catch (e) { out.orphan_err = e.message; }

  process.stdout.write(JSON.stringify(out, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
