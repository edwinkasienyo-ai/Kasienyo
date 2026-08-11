#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v252] Wanyama merit hub panel stick + assessment report load"
PM2_INSTANCES=1 pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
grep -o '252-wanyama-hub-fix' public/dashboard.html | head -1
curl -sS http://127.0.0.1:5002/api/health | head -c 200
echo
echo "[v252] deploy complete"
