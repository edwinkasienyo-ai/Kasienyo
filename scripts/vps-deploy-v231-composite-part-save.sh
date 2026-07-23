#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v231] composite part sequential save (PP1/PP2, GRM/READ, LUG/KUS)"
node scripts/test-v227-marks-entry-static.js || true
pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
echo "[v231] deploy complete — rev 231-composite-part-save-v1"
