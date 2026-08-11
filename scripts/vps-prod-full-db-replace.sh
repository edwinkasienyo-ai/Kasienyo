#!/bin/bash
# Full production DB replace from uploaded local export.
# Usage on VPS: bash /root/vps-prod-full-db-replace.sh /root/local-export-YYYYMMDD.sql
set -euo pipefail

IMPORT_SQL="${1:-}"
APP_DIR="${APP_DIR:-/var/www/imis}"
DB_NAME="${DB_NAME:-iims_school_system}"
STAMP="$(date +%Y%m%d-%H%M%S)"
LOG="/root/prod-db-replace-${STAMP}.log"

exec > >(tee -a "$LOG") 2>&1

echo "=== PROD DB FULL REPLACE $STAMP ==="
echo "Import file: $IMPORT_SQL"
echo "Database: $DB_NAME"
echo "App dir: $APP_DIR"

if [[ -z "$IMPORT_SQL" || ! -f "$IMPORT_SQL" ]]; then
  echo "ERROR: import SQL file required and must exist"
  exit 1
fi

IMPORT_BYTES=$(stat -c%s "$IMPORT_SQL" 2>/dev/null || stat -f%z "$IMPORT_SQL")
echo "Import size bytes=$IMPORT_BYTES"
[[ "${IMPORT_BYTES:-0}" -lt 10000 ]] && { echo "ERROR: import file suspiciously small"; exit 1; }

cd "$APP_DIR"
ROOT_PASS=""
if docker ps --format '{{.Names}}' | grep -q '^imis_db$'; then
  ROOT_PASS="$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD 2>/dev/null | tr -d '\r' || true)"
fi
if [[ -z "$ROOT_PASS" && -f .env ]]; then
  ROOT_PASS="$(grep -E '^MYSQL_ROOT_PASSWORD=' .env | tail -1 | cut -d= -f2- | tr -d '\r"' || true)"
fi
if [[ -z "$ROOT_PASS" ]]; then
  echo "ERROR: cannot read MYSQL_ROOT_PASSWORD"
  exit 1
fi

echo "--- STEP 1: maintenance (stop app) ---"
docker stop imis_app 2>/dev/null || true
sleep 2

echo "--- STEP 3: pre-drop counts ---"
docker exec imis_db mysql -uroot -p"$ROOT_PASS" -N -e \
  "SELECT 'users', COUNT(*) FROM ${DB_NAME}.users UNION ALL SELECT 'institutions', COUNT(*) FROM ${DB_NAME}.institutions UNION ALL SELECT 'learners', COUNT(*) FROM ${DB_NAME}.learners;" || true

echo "--- STEP 3c: DROP and CREATE database ---"
docker exec imis_db mysql -uroot -p"$ROOT_PASS" -e "DROP DATABASE IF EXISTS \`${DB_NAME}\`; CREATE DATABASE \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

echo "--- STEP 3d: confirm empty ---"
TABLES=$(docker exec imis_db mysql -uroot -p"$ROOT_PASS" -N -e "USE \`${DB_NAME}\`; SHOW TABLES;" | wc -l)
echo "Tables after recreate: $TABLES (expect 0)"
[[ "$TABLES" != "0" ]] && { echo "ERROR: database not empty after recreate"; exit 1; }

echo "--- STEP 4a: import local export ---"
docker exec -i imis_db mysql -uroot -p"$ROOT_PASS" "$DB_NAME" < "$IMPORT_SQL"

echo "--- STEP 5a: table row counts ---"
docker exec imis_db mysql -uroot -p"$ROOT_PASS" -e \
  "SELECT table_name, table_rows FROM information_schema.tables WHERE table_schema='${DB_NAME}' ORDER BY table_name;" > /root/prod-table-counts-${STAMP}.txt
head -20 /root/prod-table-counts-${STAMP}.txt
echo "... saved full list to /root/prod-table-counts-${STAMP}.txt"

echo "--- STEP 5b: users spot check ---"
docker exec imis_db mysql -uroot -p"$ROOT_PASS" -e \
  "SELECT id, username, full_name, role FROM ${DB_NAME}.users ORDER BY id;"

echo "--- STEP 6a: restart app ---"
cd "$APP_DIR"
docker compose -f docker-compose.prod.yml up -d app 2>/dev/null || docker start imis_app
sleep 15
docker ps --format '{{.Names}} {{.Status}}' | grep imis_app || true

echo "--- STEP 6b: health check ---"
curl -sf http://127.0.0.1:8080/api/health/live >/dev/null 2>&1 && echo "health/live OK via :8080" || \
curl -sf http://127.0.0.1/api/health/live >/dev/null 2>&1 && echo "health/live OK via :80" || \
docker exec imis_app wget -q -O- http://127.0.0.1:5002/api/health/live >/dev/null && echo "health/live OK inside container" || echo "WARN: health check did not pass yet"

echo "--- STEP 7: resources ---"
free -h || true
df -h / /var/lib/docker 2>/dev/null || df -h /
docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}' 2>/dev/null | head -10 || true

echo "=== DONE log=$LOG ==="
