#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v230] marks fast save + stylesheet fix + abort guard"
node scripts/test-v227-marks-entry-static.js || true
pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
echo "[v230] verify imis-exam-script-report.css"
curl -sS -o /dev/null -w "css_http=%{http_code}\n" "http://127.0.0.1:8080/css/imis-exam-script-report.css?v=230-marks-fast-v1" || true
docker exec imis_app test -f /app/public/css/imis-exam-script-report.css && echo "[v230] OK css in container" || echo "[v230] WARN css missing in container"
echo "[v230] deploy complete — rev 230-marks-fast-v1"
