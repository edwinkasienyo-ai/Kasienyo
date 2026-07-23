#!/usr/bin/env bash
# v219 — Marks entry: cancel background work on navigation + auto REV reload
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"

echo "[IMIS] v219 marks-entry-dispose deploy"

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env || true
  pm2 save || true
  sleep 5
  pm2 status imis 2>/dev/null | head -8 || true
fi

curl -fsS -m 12 http://127.0.0.1:5002/api/health && echo " health OK"
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '218-marks-entry-dispose' | head -1 || echo "WARN: cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=218-marks-entry-dispose" 2>/dev/null | grep -o 'rev739-marks-entry-dispose-v218' | head -1 || echo "WARN: REV missing"
echo "[IMIS] v219 complete"
