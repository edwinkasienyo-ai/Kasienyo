#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v241] Fix learner save abort + active batch fallback for moderation/merit"
pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
echo "[v241] verify dashboard.js"
curl -sS -o /dev/null -w "dashboard_js_http=%{http_code}\n" "http://127.0.0.1:8080/dashboard.js?v=241-save-batch-fix-v1" || true
echo "[v241] deploy complete — rev 241-save-batch-fix-v1"
