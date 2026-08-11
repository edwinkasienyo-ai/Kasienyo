#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v256] Wanyama assessment report + provisional merit + 9 LA columns"
PM2_INSTANCES=1 pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
grep -o '256-wanyama-assessment-merit' public/dashboard.html | head -1
curl -sS http://127.0.0.1:5002/api/health | head -c 200
echo
echo "[v256] deploy complete"
