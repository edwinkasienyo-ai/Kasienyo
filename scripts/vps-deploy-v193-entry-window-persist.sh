#!/usr/bin/env bash
# v193 — Entry window persist fix + force-open Joel Omino & Wanyama
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v193 entry-window-persist deploy"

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
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '193-entry-window-persist' | head -1 || echo "WARN: v193 cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=193-entry-window-persist" 2>/dev/null | grep -o 'rev714-entry-window-persist-v193' | head -1 || echo "WARN: REV missing"
node scripts/vps-query-entry-windows.js | tail -20

curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 OK]"
echo "[IMIS] v193 complete — Ctrl+Shift+R"
