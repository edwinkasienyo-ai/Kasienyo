#!/usr/bin/env bash
# v206 — PP1 no double-count; partial composite totals (PP1 only → TOT=PP1)
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v206 composite-partial-sum-no-double deploy"

node -e "require('./src/services/joelOminoLearningAreaGroups.js'); require('./src/services/examWorkflowPipelineService.js');" \
  || { echo "FATAL: server modules failed to load — aborting deploy"; exit 1; }

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env || pm2 restart all --update-env || true
  pm2 save || true
  pm2 status imis 2>/dev/null | head -8 || pm2 list | head -12
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  docker restart "$CONTAINER" || true
  sleep 8
fi

echo "[IMIS] Live verify:"
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '206-composite-partial-sum-no-double' | head -1 || echo "WARN: cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=206-composite-partial-sum-no-double" 2>/dev/null | grep -o 'rev727-composite-partial-sum-no-double-v206' | head -1 || echo "WARN: REV missing"
curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 OK]"
echo "[IMIS] v206 complete — Ctrl+Shift+R on Marks Entry"
