#!/bin/bash
# READ-ONLY production dump for Task 1 local sync (no triggers = easier import).
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
cd "$APP_DIR"
mkdir -p backups
OUT="backups/task1-prod-readonly-notriggers-$(date +%Y%m%d-%H%M%S).sql.gz"
ROOT_PASS="$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD 2>/dev/null | tr -d '\r')"
docker exec imis_db mysqldump -uroot -p"$ROOT_PASS" --single-transaction --skip-triggers --routines iims_school_system | gzip > "$OUT"
BYTES=$(stat -c%s "$OUT" 2>/dev/null || stat -f%z "$OUT")
echo "READONLY_DUMP_OK path=$OUT bytes=$BYTES"
echo "Production database was not modified — only read via mysqldump"
