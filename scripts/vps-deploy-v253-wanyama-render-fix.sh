#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v253] Wanyama crest logo + merit render fix"
PM2_INSTANCES=1 pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
grep -o '253-wanyama-render-fix' public/dashboard.html | head -1
curl -sS http://127.0.0.1:5002/api/health | head -c 200
echo
echo "[v253] deploy complete"
