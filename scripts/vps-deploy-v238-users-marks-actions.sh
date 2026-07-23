#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v238] Institution Users Directory — marks entry Deactivate/Reactivate actions"
pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
echo "[v238] verify dashboard.js"
curl -sS -o /dev/null -w "dashboard_js_http=%{http_code}\n" "http://127.0.0.1:8080/dashboard.js?v=238-users-marks-actions-v1" || true
echo "[v238] deploy complete — rev 238-users-marks-actions-v1"
