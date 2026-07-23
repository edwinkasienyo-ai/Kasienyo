#!/usr/bin/env bash
# v208 — Marks entry: show learners immediately; load marks in background; skip phantom purge on GET
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v208 marks-entry-fast-load deploy"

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

echo "[IMIS] Route smoke tests:"
curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " health OK"
curl -sS -m 12 -o /dev/null -w "nominal-roll HTTP %{http_code}\n" \
  "http://127.0.0.1:5002/api/exam-engine/workflow/nominal-roll?batch_id=1" || true
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '208-marks-entry-fast-load' | head -1 || echo "WARN: cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=208-marks-entry-fast-load" 2>/dev/null | grep -o 'rev729-marks-entry-fast-load-v208' | head -1 || echo "WARN: REV missing"
echo "[IMIS] v208 complete — Ctrl+Shift+R on dashboard"
