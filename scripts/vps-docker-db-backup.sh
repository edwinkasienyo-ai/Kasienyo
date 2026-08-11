#!/bin/bash
# Docker DB backup when MySQL runs in imis_db container (fixes host mysqldump failure).
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
cd "$APP_DIR"
mkdir -p backups
STAMP=$(date +%Y%m%d-%H%M%S)
OUT="backups/pre-deploy-${STAMP}.sql.gz"
DB_NAME="${DB_NAME:-iims_school_system}"

# Prefer password from running container (authoritative); .env may be missing or overwritten.
ROOT_PASS=""
if docker ps --format '{{.Names}}' | grep -q '^imis_db$'; then
  ROOT_PASS="$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD 2>/dev/null | tr -d '\r' || true)"
fi
if [[ -z "$ROOT_PASS" && -f .env ]]; then
  ROOT_PASS="$(grep -E '^MYSQL_ROOT_PASSWORD=' .env | tail -1 | cut -d= -f2- | tr -d '\r"' || true)"
fi
if [[ -z "$ROOT_PASS" ]]; then
  echo "ERROR: cannot read MYSQL_ROOT_PASSWORD from imis_db container or .env"
  exit 1
fi

if docker ps --format '{{.Names}}' | grep -q '^imis_db$'; then
  docker exec imis_db mysqldump -uroot -p"$ROOT_PASS" --single-transaction --routines --triggers "$DB_NAME" | gzip > "$OUT"
else
  echo "imis_db container not running"
  exit 1
fi
BYTES=$(stat -c%s "$OUT" 2>/dev/null || stat -f%z "$OUT")
echo "BACKUP_OK path=$OUT size=$(du -h "$OUT"|cut -f1) bytes=$BYTES"
[[ "${BYTES:-0}" -lt 1000 ]] && exit 1
