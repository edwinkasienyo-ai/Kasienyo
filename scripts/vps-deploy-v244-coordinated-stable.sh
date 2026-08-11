#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v244] Coordinated stable — batch bootstrap + access hubs + rev alignment"
PM2_INSTANCES=1 pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
grep -o '244-coordinated-stable-v1' public/dashboard.html | head -1
curl -sS http://127.0.0.1:5002/api/health | head -c 120
echo
pm2 list | head -8
echo "[v244] deploy complete"
