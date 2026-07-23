#!/usr/bin/env bash
# Quarterly restore drill — restores latest backup into throwaway DB (non-destructive to production)
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
cd "${APP_DIR}"
source .env 2>/dev/null || true

LATEST="$(ls -t backups/*.sql backups/*.sql.gz 2>/dev/null | head -1 || true)"
if [[ -z "${LATEST}" ]]; then
  echo "No backup file found in backups/"
  exit 1
fi

echo "[drill] Latest backup: ${LATEST}"
echo "[drill] Creating throwaway database imis_restore_drill..."
docker exec imis_db mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" -e "DROP DATABASE IF EXISTS imis_restore_drill; CREATE DATABASE imis_restore_drill;"

if [[ "${LATEST}" == *.gz ]]; then
  gunzip -c "${LATEST}" | docker exec -i imis_db mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" imis_restore_drill
else
  docker exec -i imis_db mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" imis_restore_drill < "${LATEST}"
fi

PROD_COUNT="$(docker exec imis_db mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" -N -e "SELECT COUNT(*) FROM learners" "${DB_NAME:-iims_school_system}" 2>/dev/null || echo 0)"
DRILL_COUNT="$(docker exec imis_db mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" -N -e "SELECT COUNT(*) FROM learners" imis_restore_drill 2>/dev/null || echo 0)"

echo "[drill] learners production=${PROD_COUNT} restored=${DRILL_COUNT}"
docker exec imis_db mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" -e "DROP DATABASE imis_restore_drill;"
echo "[drill] Restore drill complete — drop database cleaned up"
