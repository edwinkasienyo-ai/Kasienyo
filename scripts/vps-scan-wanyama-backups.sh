#!/usr/bin/env bash
set -euo pipefail
BACKUPS=(
  "/var/backups/imis/iims_school_system_20260719_105111.sql"
  "/var/backups/imis/iims_school_system_20260719_100702.sql"
  "/var/backups/imis/iims_school_system_20260717_131616.sql"
  "/var/www/imis/backups/imis-db-2026-07-28T05-16-52-991Z.sql"
  "/var/www/imis/backups/imis-db-2026-07-28T08-33-40-082Z.sql"
)
for f in "${BACKUPS[@]}"; do
  [ -f "$f" ] || continue
  echo "=== $f ==="
  sz=$(stat -c%s "$f" 2>/dev/null || echo 0)
  echo "size_bytes=$sz"
  grep -c "INSERT INTO \`exam_marks_records\`" "$f" 2>/dev/null || echo "marks_inserts=0"
  grep "exam_marks_records" "$f" | grep -o "institution_id.*4" | head -3 || true
  # Count institution 4 marks in INSERT lines (approx)
  awk '/INSERT INTO `exam_marks_records`/{p=1} p{print}' "$f" 2>/dev/null | grep -o "(4," | wc -l || true
  echo ""
done
