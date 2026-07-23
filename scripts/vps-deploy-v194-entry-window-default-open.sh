#!/usr/bin/env bash
# v194 — Entry window default-open policy + force-open Joel Omino & Wanyama batches
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v194 entry-window-default-open deploy"

node scripts/vps-force-open-entry-windows.js

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env || true
  pm2 save || true
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  docker restart "$CONTAINER" || true
  sleep 8
fi

echo "[IMIS] Live verify:"
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '194-entry-window-default-open' | head -1 || echo "WARN: v194 cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=194-entry-window-default-open" 2>/dev/null | grep -o 'rev715-entry-window-default-open-v194' | head -1 || echo "WARN: REV missing"
node scripts/vps-query-entry-windows.js 2>/dev/null | tail -25 || true

curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 OK]"
echo "[IMIS] v194 complete — Ctrl+Shift+R on Marks Entry"
