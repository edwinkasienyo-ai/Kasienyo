#!/usr/bin/env bash
# v214 — Joel fast save, open entry auth on bulk save, PP1/composite data correction
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v214 joel-fast-save deploy"

node -e "require('./src/services/joelOminoLearningAreaGroups.js'); require('./src/services/examWorkflowPipelineService.js');" \
  || { echo "FATAL: server modules failed to load"; exit 1; }

echo "[IMIS] Purging phantom composite marks (Grade 1–9)..."
node scripts/purge-phantom-composite-marks-joel.js --institution 3 || echo "WARN: purge script returned non-zero"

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
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '214-joel-fast-save' | head -1 || echo "WARN: cache bust missing"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=214-joel-fast-save" 2>/dev/null | grep -o 'rev735-joel-fast-save-v214' | head -1 || echo "WARN: REV missing"
echo "[IMIS] v214 complete — Ctrl+Shift+R on dashboard"
