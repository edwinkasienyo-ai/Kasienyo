#!/usr/bin/env bash
# Import full IMIS database into Docker MySQL (production VPS).
set -eu

APP_DIR="${APP_DIR:-/var/www/imis}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
SQL_FILE="${1:-${APP_DIR}/deploy/seeds/imis-full-production.sql}"

log() { echo "[import-db] $(date -u +%H:%M:%S) $*"; }

if [ ! -f "${SQL_FILE}" ]; then
  log "No SQL seed at ${SQL_FILE} - skipping."
  exit 0
fi

cd "${APP_DIR}"
[ -f .env ] || { log "ERROR: .env missing"; exit 1; }

set -a
# shellcheck disable=SC1091
. ./.env
set +a

ROOT_PASS="${MYSQL_ROOT_PASSWORD:-}"
DB_NAME="${DB_NAME:-iims_school_system}"
DB_USER="${DB_USER:-imis_app}"
DB_PASS="${DB_PASS:-${IMIS_DB_PASS:-}}"

if [ -z "${ROOT_PASS}" ]; then
  log "ERROR: MYSQL_ROOT_PASSWORD not set in .env"
  exit 1
fi

log "Waiting for MySQL..."
i=0
while [ "$i" -lt 60 ]; do
  if docker compose -f "${COMPOSE_FILE}" exec -T db mysqladmin ping -h localhost -uroot -p"${ROOT_PASS}" --silent 2>/dev/null; then
    break
  fi
  i=$((i + 1))
  sleep 2
  if [ "$i" -eq 60 ]; then
    log "ERROR: MySQL not ready"
    exit 1
  fi
done

SIZE_MB=$(du -m "${SQL_FILE}" | awk '{print $1}')
log "Importing ${SQL_FILE} (${SIZE_MB} MB) into ${DB_NAME}..."

docker compose -f "${COMPOSE_FILE}" exec -T db mysql -uroot -p"${ROOT_PASS}" -e \
  "DROP DATABASE IF EXISTS \`${DB_NAME}\`; CREATE DATABASE \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

cat "${SQL_FILE}" | docker compose -f "${COMPOSE_FILE}" exec -T db mysql -uroot -p"${ROOT_PASS}" "${DB_NAME}"

if [ -n "${DB_USER}" ] && [ -n "${DB_PASS}" ]; then
  docker compose -f "${COMPOSE_FILE}" exec -T db mysql -uroot -p"${ROOT_PASS}" -e \
    "CREATE USER IF NOT EXISTS '${DB_USER}'@'%' IDENTIFIED BY '${DB_PASS}'; GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'%'; FLUSH PRIVILEGES;" 2>/dev/null || true
fi

JOEL_COUNT=$(docker compose -f "${COMPOSE_FILE}" exec -T db mysql -uroot -p"${ROOT_PASS}" -N -e \
  "SELECT COUNT(*) FROM \`${DB_NAME}\`.institutions WHERE institution_code='042/CS/001' OR LOWER(institution_name) LIKE '%joel omino%';" 2>/dev/null || echo "0")
USER_COUNT=$(docker compose -f "${COMPOSE_FILE}" exec -T db mysql -uroot -p"${ROOT_PASS}" -N -e \
  "SELECT COUNT(*) FROM \`${DB_NAME}\`.users WHERE institution_id IN (SELECT id FROM \`${DB_NAME}\`.institutions WHERE institution_code='042/CS/001');" 2>/dev/null || echo "0")

log "Import complete. Joel Omino institutions: ${JOEL_COUNT}, Joel Omino users: ${USER_COUNT}"
docker compose -f "${COMPOSE_FILE}" restart app nginx 2>/dev/null || true
log "App restarted."
