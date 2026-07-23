#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v234] Composite sum fix + marks entry performance"

echo "[v234] regression tests"
node scripts/test-composite-sum-regression.js

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

pm2 reload imis --update-env || pm2 restart imis
sleep 6
pm2 list
curl -sS -o /dev/null -w "health=%{http_code}\n" http://127.0.0.1:5002/api/health

echo "[v234] composite audit (dry-run) for demo institutions"
for INST in 5 6; do
  node scripts/audit-fix-composite-totals-active-batch.js --dry-run --inst=$INST 2>&1 | tail -15 || true
done

echo "[v234] complete — hard refresh (234-composite-sum-v1, REV=rev749-composite-sum-fix-v234)"
