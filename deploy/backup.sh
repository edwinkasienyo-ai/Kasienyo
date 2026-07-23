#!/usr/bin/env bash
# Full backup: MySQL dump + uploads manifest via IMIS backup API / scripts
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
STAMP="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
BACKUP_DIR="${APP_DIR}/backups"

mkdir -p "${BACKUP_DIR}"
cd "${APP_DIR}"

if [[ -f scripts/backup-db.sh ]]; then
  bash scripts/backup-db.sh
elif [[ -f scripts/backup-db.ps1 ]]; then
  echo "Use scripts/backup-db.ps1 on Windows"
else
  source .env 2>/dev/null || true
  mysqldump -h "${DB_HOST:-127.0.0.1}" -u "${DB_USER}" -p"${DB_PASS}" "${DB_NAME}" \
    > "${BACKUP_DIR}/imis-db-${STAMP}.sql"
fi

tar -czf "${BACKUP_DIR}/imis-uploads-${STAMP}.tar.gz" -C "${APP_DIR}" uploads 2>/dev/null || true
echo "[backup] Saved to ${BACKUP_DIR}/imis-*-${STAMP}.*"
