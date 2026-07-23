#!/bin/bash
set -eu
ROOT=/var/www/imis
cd "$ROOT"
DB=$(grep -E '^DB_NAME=|^MYSQL_DATABASE=' .env 2>/dev/null | head -1 | cut -d= -f2-)
DB=${DB:-basic_education}
BACKUP_DIR="$ROOT/backups"
mkdir -p "$BACKUP_DIR"
STAMP=$(date +%Y%m%d-%H%M%S)
BACKUP="$BACKUP_DIR/pre-tier1-${STAMP}.sql"

echo "=== Tier 1 pre-check (duplicate/orphan) ==="
node scripts/tier1-duplicate-orphan-check.js | tee "/tmp/tier1-pre-check-${STAMP}.json"

echo "=== Phase 0 backup -> $BACKUP ==="
mysqldump "$DB" > "$BACKUP"
ls -lh "$BACKUP"

echo "=== Apply 028_tier1_exam_remediation.sql ==="
mysql "$DB" < sql/migrations/028_tier1_exam_remediation.sql

echo "=== Verify UNIQUE index ==="
mysql "$DB" -N -e "SHOW INDEX FROM exam_merit_lists WHERE Key_name='uq_exam_merit_inst_batch_grade';"

echo "=== Verify idempotency column ==="
mysql "$DB" -N -e "SHOW COLUMNS FROM exam_marks_entry_trail LIKE 'idempotency_key';"

echo "=== Post-migration duplicate check (expect 0 groups) ==="
node scripts/tier1-duplicate-orphan-check.js

echo "=== Tests ==="
node scripts/test-marks-entry-progress.js
node scripts/test-merit-g123-active.js

echo "[tier1-migration] Done"
