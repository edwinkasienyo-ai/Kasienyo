#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v240] DOS + institution admin — full Exam Moderation and Merit Lists access"
pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
echo "[v240] verify dashboard.js"
curl -sS -o /dev/null -w "dashboard_js_http=%{http_code}\n" "http://127.0.0.1:8080/dashboard.js?v=240-dos-exam-access-v1" || true
echo "[v240] deploy complete — rev 240-dos-exam-access-v1"
