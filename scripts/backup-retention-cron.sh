#!/bin/bash
# Keep /var/www/imis/backups under 3GB — retain 3 newest SQL dumps.
set -euo pipefail
DIR="${IMIS_BACKUP_DIR:-/var/www/imis/backups}"
KEEP="${IMIS_BACKUP_KEEP:-3}"
[ -d "$DIR" ] || exit 0
ls -t "$DIR"/*.sql 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r f; do
  echo "Removing old backup: $f ($(du -sh "$f" | cut -f1))"
  rm -f "$f"
done
find "$DIR" -name "*.sql.gz" -mtime +14 -delete 2>/dev/null || true
du -sh "$DIR" 2>/dev/null || true
