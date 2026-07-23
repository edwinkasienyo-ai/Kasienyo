#!/usr/bin/env bash
# Restore from SQL dump + optional uploads tarball
# Usage: bash deploy/restore.sh /path/to/imis-db-YYYY.sql [uploads.tar.gz]
set -euo pipefail

SQL_FILE="${1:-}"
UPLOADS_TAR="${2:-}"
APP_DIR="${APP_DIR:-/var/www/imis}"

if [[ ! -f "${SQL_FILE}" ]]; then
  echo "Usage: $0 /path/to/imis-db.sql [uploads.tar.gz]"
  exit 1
fi

cd "${APP_DIR}"
source .env 2>/dev/null || true

echo "[restore] Stopping PM2..."
pm2 stop imis || true

echo "[restore] Importing ${SQL_FILE}..."
mysql -h "${DB_HOST:-127.0.0.1}" -u "${DB_USER}" -p"${DB_PASS}" "${DB_NAME}" < "${SQL_FILE}"

if [[ -n "${UPLOADS_TAR}" && -f "${UPLOADS_TAR}" ]]; then
  echo "[restore] Extracting uploads..."
  tar -xzf "${UPLOADS_TAR}" -C "${APP_DIR}"
fi

echo "[restore] Starting PM2..."
pm2 start imis || pm2 restart imis
echo "[restore] Done."
