#!/usr/bin/env bash
# v211 — Joel Omino: open marks entry (no auth/window gate), stream filter, performance
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v211 joel-open-marks-entry deploy"

node -e "require('./src/services/joelOminoLearningAreaGroups.js'); require('./src/services/examWorkflowPipelineService.js');" \
  || { echo "FATAL: server modules failed to load"; exit 1; }

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env || pm2 restart all --update-env || true
  pm2 save || true
  sleep 3
  pm2 status imis 2>/dev/null | head -8 || pm2 list | head -12
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  docker restart "$CONTAINER" || true
  sleep 8
fi

curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " health OK"
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '211-joel-open-marks-entry' | head -1 || echo "WARN: cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=211-joel-open-marks-entry" 2>/dev/null | grep -o 'rev732-joel-open-marks-entry-v211' | head -1 || echo "WARN: REV missing"
echo "[IMIS] v211 complete — Ctrl+Shift+R on dashboard"
