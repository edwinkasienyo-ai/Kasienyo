#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v245] OCR upload + G9 Violet Agri/SST wave6 + coverage audit"
node scripts/build-wave6-g9-violet-agri-sst.js
node scripts/import-joel-handwritten-marks-batch83.js --section="Grade 9 / Violet / agriculture"
node scripts/import-joel-handwritten-marks-batch83.js --section="Grade 9 / Violet / social_studies"
node scripts/audit-joel-marks-coverage-all.js | tee scripts/data/joel-coverage-after-wave6.txt
PM2_INSTANCES=1 pm2 reload imis --update-env
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi
grep -o '245-ocr-violet-wave6' public/dashboard.html | head -1
curl -sS http://127.0.0.1:5002/api/health | head -c 120
echo
pm2 list | head -8
echo "[v245] deploy complete"
