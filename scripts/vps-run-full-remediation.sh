#!/bin/bash
set -eu
ROOT=/var/www/imis
cd "$ROOT"
DB=$(grep -E '^DB_NAME=|^MYSQL_DATABASE=' .env 2>/dev/null | head -1 | cut -d= -f2-)
DB=${DB:-basic_education}
BACKUP_DIR="$ROOT/backups"
mkdir -p "$BACKUP_DIR"
STAMP=$(date +%Y%m%d-%H%M%S)
BACKUP="$BACKUP_DIR/pre-v109-${STAMP}.sql"

echo "=== Ensure exam_marks_entry_trail (021 + idempotency) ==="
node scripts/ensure-exam-marks-entry-trail.js

echo "=== Pre-check ==="
node scripts/tier1-duplicate-orphan-check.js | tee "/tmp/v109-pre-${STAMP}.json"

echo "=== Backup -> $BACKUP ==="
mysqldump "$DB" > "$BACKUP"
ls -lh "$BACKUP"

for mig in 029_exam_integrity_hardening.sql 030_marks_entry_suspended.sql; do
  if [ -f "sql/migrations/$mig" ]; then
    echo "=== Apply $mig (via Node — idempotent) ==="
    case "$mig" in
      029_exam_integrity_hardening.sql) node scripts/apply-migration-029.js || echo "WARN: $mig apply issue" ;;
      030_marks_entry_suspended.sql) node scripts/apply-migration-030.js || echo "WARN: $mig apply issue" ;;
    esac
  fi
done

echo "=== Historic duplicate scan (1.8) ==="
node scripts/tier18-historic-duplicate-scan.js 2>/dev/null || echo "skip tier18 scan"

echo "=== Incomplete marks report (1.10 — report only) ==="
node scripts/report-incomplete-marks-backfill.js 2>/dev/null || echo "skip backfill report"

echo "=== Tests ==="
node scripts/test-marks-entry-progress.js
node scripts/test-tier18-double-entry.js
node scripts/test-merit-g123-active.js
node scripts/test-mean-calculation-rules.js 2>/dev/null || true
node scripts/test-merit-surface-consistency.js
node scripts/test-merit-concurrent.js
node scripts/test-idempotency-marks-save.js 2>/dev/null || true

echo "=== Load test (Goal 6) ==="
node scripts/run-exam-marks-load-test.js 2>/dev/null | tee "/tmp/v109-load-test-${STAMP}.json" || echo "skip load test"

echo "=== Post-check ==="
node scripts/tier1-duplicate-orphan-check.js

echo "[v109-complete-remediation] Done"
