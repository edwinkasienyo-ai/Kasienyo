#!/usr/bin/env bash
# Load full DB seed (Joel Omino included). Run on VPS: cd /var/www/imis && bash IMPORT-DATA-NOW.sh
set -eu

APP_DIR="${APP_DIR:-/var/www/imis}"
cd "${APP_DIR}"

for f in IMPORT-DATA-NOW.sh deploy/import-db-docker.sh; do
  if [ -f "$f" ]; then
    tr -d '\r' < "$f" > "${f}.lf" && mv "${f}.lf" "$f"
  fi
done

chmod +x deploy/import-db-docker.sh 2>/dev/null || true

if [ ! -f deploy/seeds/imis-full-production.sql ]; then
  echo "[IMPORT-DATA-NOW] ERROR: deploy/seeds/imis-full-production.sql missing"
  exit 1
fi

bash deploy/import-db-docker.sh deploy/seeds/imis-full-production.sql
echo "[IMPORT-DATA-NOW] Done. Test: https://www.theimis.com/api/health"
