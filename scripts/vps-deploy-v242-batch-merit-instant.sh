#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v242] Instant active batch + provisional merit list display"
pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
echo "[v242] verify workflow pipeline"
curl -sS -o /dev/null -w "workflow_js_http=%{http_code}\n" "http://127.0.0.1:8080/js/imis-exam-workflow-pipeline.js?v=242-batch-merit-instant-v1" || true
echo "[v242] deploy complete — rev 242-batch-merit-instant-v1"
