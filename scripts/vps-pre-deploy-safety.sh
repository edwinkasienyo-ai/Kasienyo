#!/bin/bash
# PRE-DEPLOY safety net — run from /var/www/imis BEFORE any production change.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
PORT="${PORT:-5002}"
cd "$APP_DIR"

echo "=== PRE-DEPLOY 0b — Git state ==="
git log --oneline -5 2>/dev/null || echo "WARN: not a git repo or git missing"
git status -sb 2>/dev/null || true
ROLLBACK=$(git rev-parse HEAD 2>/dev/null || echo "unknown")
echo "ROLLBACK_TARGET=$ROLLBACK"

echo ""
echo "=== PRE-DEPLOY 0c — Service baseline ==="
pm2 list 2>/dev/null || echo "PM2: no processes"
docker compose -f docker-compose.prod.yml ps 2>/dev/null || docker ps --format 'table {{.Names}}\t{{.Status}}' 2>/dev/null || true
echo "--- build-info (port ${PORT}) ---"
curl -sf "http://127.0.0.1:${PORT}/api/build-info" | head -c 800 || echo "FAIL: build-info not responding on ${PORT}"
echo ""
echo "--- health ---"
curl -sf -o /dev/null -w "health HTTP %{http_code}\n" --max-time 8 "http://127.0.0.1:${PORT}/api/health/live" || echo "health FAIL"

echo ""
echo "=== PRE-DEPLOY 0a — Database backup ==="
mkdir -p "$APP_DIR/backups"
STAMP=$(date +%Y%m%d-%H%M%S)
DUMP="$APP_DIR/backups/pre-deploy-${STAMP}.sql"

DB_NAME="${DB_NAME:-iims_school_system}"
if [[ -f .env ]]; then
  DB_NAME=$(grep -E '^DB_NAME=' .env | tail -1 | cut -d= -f2- | tr -d '\r"' || echo "$DB_NAME")
fi

if command -v mysqldump >/dev/null 2>&1; then
  # shellcheck disable=SC1091
  [[ -f .env ]] && set -a && source .env && set +a
  DB_USER="${DB_USER:-root}"
  DB_HOST="${DB_HOST:-127.0.0.1}"
  if [[ -n "${DB_PASS:-}" ]]; then
    mysqldump -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" --single-transaction --routines --triggers "$DB_NAME" > "$DUMP"
  else
    mysqldump --single-transaction --routines --triggers "$DB_NAME" > "$DUMP"
  fi
  gzip -f "$DUMP"
  DUMP="${DUMP}.gz"
  SIZE=$(du -h "$DUMP" | cut -f1)
  BYTES=$(stat -c%s "$DUMP" 2>/dev/null || stat -f%z "$DUMP")
  if [[ "${BYTES:-0}" -lt 1000 ]]; then
    echo "ERROR: backup too small (${BYTES} bytes) — STOP"
    exit 1
  fi
  echo "BACKUP_OK path=$DUMP size=$SIZE bytes=$BYTES"
else
  echo "WARN: mysqldump not on host — try docker:"
  echo "  docker exec imis_db mysqldump -uroot -p\$MYSQL_ROOT_PASSWORD iims_school_system | gzip > $DUMP.gz"
fi

echo ""
echo "=== Pre-deploy safety complete. Keep backup 7+ days. Rollback commit: $ROLLBACK ==="
