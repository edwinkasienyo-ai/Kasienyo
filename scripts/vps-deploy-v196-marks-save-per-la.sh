#!/usr/bin/env bash
# v196 — Per-LA save (no false edit prompt) + global marks input unlock
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v196 marks-save-per-la deploy"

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
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '196-marks-save-per-la' | head -1 || echo "WARN: v196 cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=196-marks-save-per-la" 2>/dev/null | grep -o 'rev717-marks-save-per-la-v196' | head -1 || echo "WARN: REV missing"
curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 OK]"
echo "[IMIS] v196 complete — Ctrl+Shift+R on Marks Entry"
