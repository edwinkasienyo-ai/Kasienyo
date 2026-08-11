#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v247] Wanyama merit print — panel delegation + single-mark columns"
PM2_INSTANCES=1 pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
grep -o '247-wanyama-merit-print-v1' public/dashboard.html | head -1
curl -sS http://127.0.0.1:5002/api/health | head -c 200
echo
pm2 list | head -8
echo "[v247] deploy complete"
